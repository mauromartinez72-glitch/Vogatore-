// Centreline traced from OpenStreetMap, zoom 14. © OpenStreetMap contributors.
// Each point gives map x/y, then the crossing, construction type and optional existing model.
const paris = [
 [1323,500], [1288,482,"Pont de l’Archevêché","arch","additional"],
 [1249,466,"Pont au Double","singleIron"], [1233,454,"Petit-Pont–Cardinal-Lustiger","arch"],
 [1217,441,"Pont Saint-Michel","masonry"], [1201,428], [1183,420], [1162,407,"Pont Neuf","neuf"],
 [1145,389], [1122,370,"Pont des Arts","arts"], [1096,361],
 [1074,351,"Pont du Carrousel","concreteArch"], [1038,335], [1017,329,"Pont Royal","fiveStone"],
 [974,306,"Passerelle Léopold-Sédar-Senghor","footiron"], [940,292],
 [909,275,"Pont de la Concorde","fiveStone"], [880,273], [837,273,"Pont Alexandre III","iron","deck"],
 [802,271,"Pont des Invalides","masonry"], [753,275], [709,277,"Pont de l’Alma","alma"],
 [677,285], [649,296,"Passerelle Debilly","singleIron"], [618,319],
 [589,346,"Pont d’Iéna","masonry","downstream"], [564,374], [544,409,"Pont de Bir-Hakeim","metro"],
 [526,438], [507,464,"Pont Rouelle","railArch"], [480,498], [454,529,"Pont de Grenelle","girder"],
 [410,581,"Pont Mirabeau","mirabeau"], [382,627], [351,676], [326,710,"Pont du Garigliano","girder"],
 [304,744], [296,765],
];
const london = [
 [359,397], [366,350,"Westminster Bridge","iron","deck"], [373,306], [388,269,"Hungerford e Golden Jubilee Bridges","rail","additional"],
 [411,245], [441,225,"Waterloo Bridge","waterloo"], [486,211], [537,206],
 [565,209,"Blackfriars Bridge","fiveIron"], [579,210,"Blackfriars Railway Bridge","rail"],
 [612,214,"Millennium Bridge","millennium"], [645,218,"Southwark Bridge","fiveIron"],
 [682,222,"Cannon Street Railway Bridge","rail"], [720,229,"London Bridge","girder"],
 [765,243], [813,258], [854,268], [911,288,"Tower Bridge","bascule","downstream"],
 [957,309], [1006,330], [1062,342], [1117,337], [1160,315], [1202,281],
 [1239,254], [1284,234], [1326,237], [1364,253], [1391,281], [1408,323],
 [1418,368], [1418,405],
];

function build(points, latitude) {
 const metresPerPixel=2*Math.PI*6378137*Math.cos(latitude*Math.PI/180)/4194304;
 let distance=0;
 const nodes=points.map(([x,y,name,type,model],i)=>{
  if(i)distance+=Math.hypot(x-points[i-1][0],y-points[i-1][1])*metresPerPixel;
  return {x:(points[0][0]-x)*metresPerPixel,z:(points[0][1]-y)*metresPerPixel,distance,name,type,model};
 });
 const crossings=nodes.filter(point=>point.name);
 function segment(s) {
  let lo=0,hi=nodes.length-1;
  while(hi-lo>1){
   const middle=(lo+hi)>>1;
   if(nodes[middle].distance>s)hi=middle;
   else lo=middle;
  }
  return lo;
 }
 function slope(a,b) {
  return {x:(b.x-a.x)/(b.distance-a.distance),z:(b.z-a.z)/(b.distance-a.distance)};
 }
 const tangents=nodes.map((_,i)=>slope(nodes[Math.max(0,i-1)],nodes[Math.min(nodes.length-1,i+1)]));
 function sample(s) {
  const i=segment(s),a=nodes[i],b=nodes[i+1],m=tangents[i],n=tangents[i+1];
  const span=b.distance-a.distance,t=(s-a.distance)/span;
  if(t<0)return {x:a.x+(s-a.distance)*m.x,z:a.z+(s-a.distance)*m.z,yaw:Math.atan2(m.x,m.z)};
  if(t>1)return {x:b.x+(s-b.distance)*n.x,z:b.z+(s-b.distance)*n.z,yaw:Math.atan2(n.x,n.z)};
  const t2=t*t,t3=t2*t;
  const h00=2*t3-3*t2+1,h10=t3-2*t2+t,h01=-2*t3+3*t2,h11=t3-t2;
  const velocity=axis=>(6*t2-6*t)*(a[axis]-b[axis])/span+(3*t2-4*t+1)*m[axis]+(3*t2-2*t)*n[axis];
  return {x:h00*a.x+h10*span*m.x+h01*b.x+h11*span*n.x,
   z:h00*a.z+h10*span*m.z+h01*b.z+h11*span*n.z,
   yaw:Math.atan2(velocity('x'),velocity('z'))};
 }
 return {length:distance,crossings,sample};
}

export const riverItineraries={seine:build(paris,48.86),thames:build(london,51.50)};

export function positionAlong(itinerary, frame, station, lateral=0) {
 const point=itinerary.sample(station),yaw=point.yaw-frame.yaw;
 const cos=Math.cos(frame.yaw),sin=Math.sin(frame.yaw);
 const dx=point.x-frame.x,dz=point.z-frame.z;
 return {x:cos*dx-sin*dz+Math.cos(yaw)*lateral,z:sin*dx+cos*dz-Math.sin(yaw)*lateral,yaw};
}
