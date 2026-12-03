import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [app,sourceDir]=process.argv.slice(2);
const {riverItineraries}=await import(pathToFileURL(resolve(app,'river-itinerary.js')));
const anchors={
 seine:[
  ['Pont au Double',2.3484889,48.8526361],['Pont Neuf',2.341194,48.857200],
  ['Passerelle Léopold-Sédar-Senghor',2.32472,48.86194],['Pont Alexandre III',2.31360,48.86360],
  ['Pont d’Iéna',2.29222,48.85972],['Pont du Garigliano',2.26833,48.839361],
 ],
 thames:[
  ['Westminster Bridge',-.122,51.500832],['Waterloo Bridge',-.1169,51.5086],
  ['Blackfriars Bridge',-.1044,51.5097],['Millennium Bridge',-.098438,51.510173],
  ['London Bridge',-.08773,51.50813],['Tower Bridge',-.07536,51.50551],
 ],
};
const surveyDir=resolve(app,'media/survey');
mkdirSync(surveyDir,{recursive:true});
for(const [route,controlPoints] of Object.entries(anchors)){
 const input=JSON.parse(readFileSync(resolve(sourceDir,route+'.geojson')));
 const itinerary=riverItineraries[route],width=route==='seine'?46:72;
 const [lon0,lat0]=controlPoints[0].slice(1);
 const meterLon=111319.49*Math.cos(lat0*Math.PI/180);
 const raw=([lon,lat])=>[(lon0-lon)*meterLon,(lat-lat0)*111319.49];
 const controls=controlPoints.map(([bridge,lon,lat])=>{
  const [x,z]=raw([lon,lat]), crossing=itinerary.crossings.find(c=>c.name===bridge);
  return {x,z,dx:crossing.x-x,dz:crossing.z-z};
 });
 function project([x,z]){
  let dx=0,dz=0,sum=0;
  for(const control of controls){
   const w=1/(2500+(control.x-x)**2+(control.z-z)**2);
   dx+=w*control.dx;dz+=w*control.dz;sum+=w;
  }
  return [x+dx/sum,z+dz/sum];
 }
 const trace=Array.from({length:Math.ceil(itinerary.length/19)+2},(_,i)=>({...itinerary.sample(i*19),station:i*19}));
 const round=v=>Math.round(v*10)/10;
 const blocks=[],sourceNames=new Set(),measured={withLevels:0,withHeight:0,footprints:0};
 for(const feature of input.features){
  const properties=feature.properties||{};
  if(!feature.geometry||['roof','shed','construction','ruins'].includes(properties.subtype))continue;
  const polygons=feature.geometry.type==='MultiPolygon'?feature.geometry.coordinates:
   feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:[];
  for(const [outer,...holes] of polygons){
   if(!outer||outer.length<4)continue;
   const projected=outer.slice(0,-1).map(raw).map(project);
   const cx=projected.reduce((n,[x])=>n+x,0)/projected.length;
   const cz=projected.reduce((n,[,z])=>n+z,0)/projected.length;
   let nearest=null,d2=Infinity;
   for(const point of trace){
    const d=(point.x-cx)**2+(point.z-cz)**2;
    if(d<d2){d2=d;nearest=point;}
   }
   if(d2>(width+330)**2||d2<(width+8)**2)continue;
   const nx=Math.cos(nearest.yaw),nz=-Math.sin(nearest.yaw);
   const lateral=(cx-nearest.x)*nx+(cz-nearest.z)*nz;
   const sign=Math.sign(lateral);
   if(projected.some(([x,z])=>((x-nearest.x)*nx+(z-nearest.z)*nz)*sign<width+8))continue;
   const area=Math.abs(projected.reduce((total,[x,z],i)=>{
    const [u,v]=projected[(i+1)%projected.length];return total+x*v-u*z;
   },0))/2;
   if(area<45)continue;
   const height=Number(properties.height),levels=Number(properties.num_floors);
   const explicit=height>4&&height<320,hasLevels=levels>1&&levels<95;
   const houseHeight=explicit?height:hasLevels?levels*3.25:Math.min(route==='seine'?20:23,8+Math.sqrt(area)*.63);
   if(explicit)measured.withHeight++;
   if(hasLevels)measured.withLevels++;
   const seed=Math.abs(Math.round(cx*119+cz*43)),kind=properties.class||properties.subtype||'';
   const style=route==='thames'
     ?(houseHeight>29||kind==='commercial'?3:nearest.station>2650&&nearest.station<6100?4:seed%3)
     :(houseHeight>39?3:seed%3);
   const ring=points=>points.filter(([x,z],i,a)=>Math.hypot(x-a[(i+1)%a.length][0],z-a[(i+1)%a.length][1])>.235)
    .map(([x,z])=>[round(x-cx),round(z-cz)]);
   const shape=ring(projected);
   if(shape.length<3)continue;
   for(const s of properties.sources||[])if(s.dataset)sourceNames.add(s.dataset);
   const inner=holes.map(h=>ring(h.slice(0,-1).map(raw).map(project))).filter(h=>h.length>=3);
   blocks.push([round(nearest.station),round(lateral),round(cx),round(cz),round(houseHeight),style,shape,inner,String(feature.id||properties.id||''),properties.names?.primary||'']);
  }
 }
 if(blocks.length<150)throw new Error('Dati insufficienti: '+route);
 blocks.sort((a,b)=>a[0]-b[0]);
 measured.footprints=blocks.length;
 writeFileSync(resolve(surveyDir,route+'.json'),JSON.stringify({
  source:'Overture Maps Foundation, categoria buildings, e fornitori originali',
  sources:[...sourceNames].sort(),measured,blocks,
 }));
 console.log(route,measured,[...sourceNames].sort());
}
