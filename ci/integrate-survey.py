from pathlib import Path
import sys
app=Path(sys.argv[1])
def edit(name, replacements):
    p=app/name
    text=p.read_text()
    for before,after in replacements:
        if before not in text: raise RuntimeError(f'{name}: {before}')
        text=text.replace(before,after,1)
    p.write_text(text)

edit('river-navigation3d.js',[
 ("import {riverfronts}", "import {makeSurvey} from './river-survey.js';\nimport {riverfronts}"),
 (" const loader=new THREE.TextureLoader();", " const loader=new THREE.TextureLoader();\n let survey=null;"),
 ("Promise.all((london?['waterloo','blackfriars']:['neuf','limestone']).map(name=>\n   loadTexture(`media/river-closeup/${name}.webp`,true,true))),","Promise.all((london?['media/river-closeup/waterloo.webp','media/river-closeup/blackfriars.webp']:['media/river-closeup/neuf.webp','media/survey/seine-quay.webp']).map(name=>\n   loadTexture(name,true,true))),"),
 ("box(quays,style==='park'?lawn:paving,x+side*57,quayLevel-.29,0,103,.56,sectionLength+.008);",
  "box(quays,style==='park'?lawn:paving,x+side*197,quayLevel-.29,0,383,.56,sectionLength+.015);"),
 ("if(building&&!reserved)house(houses","if(building&&!reserved&&!survey)house(houses"),
 ("  Promise.all(frontageKeys.map(key=>loadTexture(`media/riverfront/${key}.webp`,true))),",
 "  Promise.all(frontageKeys.map(key=>loadTexture(`media/${/^(butlers-|marche-)/.test(key)?'survey':'riverfront'}/${key}.webp`,true))),"),
 (" for(const landmark of landmarksByRoute)if(!modeledBuildings.has(landmark.name))riverfrontBuilding(landmark);",""" for(const landmark of landmarksByRoute)if(!modeledBuildings.has(landmark.name))riverfrontBuilding(landmark);
 survey=await makeSurvey(location,itinerary,{compact,base:quayLevel-.012,keepClear:(s,lateral,name)=>{
  if(name&&modeledBuildings.has(name))return true;
  return frontages.some(front=>front.side===Math.sign(lateral)&&
    Math.abs(front.distance-s)<front.radius*.88&&Math.abs(lateral)<quay+125);
 }});
 channel.add(survey.group);"""),
 ("  frame=itinerary.sample(distance);","  frame=itinerary.sample(distance);\n  survey.update(distance,frame);"),
 ("  disposeArchitecture(architecture);","  disposeArchitecture(architecture);\n  survey.dispose();"),
 ("  merge(bridge);\n }\n const crossings", """  merge(bridge);
  if(london&&bridge===downstream){
   // Correct the elevation of the high walkways without moving the navigation span or piers.
   for(const mesh of bridge.children){
    const geometry=mesh.geometry,position=geometry.getAttribute('position');
    for(let i=0;i<position.count;i++){
     const y=position.getY(i);
     if(y<=8.5)continue;
     position.setY(i,y<=22.64?8.5+(y-8.5)*(33.5/14.14):42+(y-22.64)*1.31);
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
   }
  }
 }
 const crossings"""),
])
edit('riverfront.js',[
 (" seine: [\n",""" seine: [
  {name:'Quai du Marché-Neuf',bridge:'Pont Saint-Michel',along:-42,side:-1,width:69,setback:15,parts:[
   {texture:'marche-facade',at:0,width:69,height:21,depth:16,top:'mansard'},
  ]},
"""),
 (" thames: [\n",""" thames: [
  {name:'Butler’s Wharf',bridge:'Tower Bridge',along:132,side:-1,width:127,setback:23,parts:[
   {texture:'butlers-west',at:31,width:57,height:23,depth:25,top:'civic'},
   {texture:'butlers-centre',at:-12,width:33,height:22,depth:26,offset:2.6,top:'mansard'},
   {texture:'butlers-east',at:-44,width:30,height:23,depth:25,offset:3.1,top:'civic'},
  ]},
"""),
])
edit('photo-assets.js',[
 ("material.color.multiplyScalar(.68)","material.color.multiplyScalar(.86)"),
 ("export async function loadPhotoAssets(){","export async function loadPhotoAssets({compact=false}={}){"),
 (" const [tree,rock,atlas"," const [tree,rock,scan,atlas"),
 ("loader.loadAsync(new URL('rocks.glb',root).href),tl.loadAsync","loader.loadAsync(new URL('rocks.glb',root).href),\n  compact?null:loader.loadAsync(new URL('survey/rock_moss_set_01/rock_moss_set_01.gltf',root).href),tl.loadAsync"),
 ("  ...['forest-floor.jpg','grass-normal.jpg','grass-rough.jpg','shore-diff.jpg','shore-nor_gl.jpg','shore-rough.jpg','sky.jpg'",
 """  ...(compact?['forest-floor.jpg','grass-normal.jpg','grass-rough.jpg','shore-diff.jpg','shore-nor_gl.jpg','shore-rough.jpg']:
    ['survey/forest-diff.webp','survey/forest-normal.webp','survey/forest-rough.webp','survey/foreshore-diff.webp','survey/foreshore-normal.webp','survey/foreshore-rough.webp']).map(n=>tl.loadAsync(new URL(n,root).href)),
  ...['sky.jpg'"""),
 ("rocks:rockParts(rock.scene)","rocks:scan?[...rockParts(rock.scene),...rockParts(scan.scene)]:rockParts(rock.scene),compact"),
])
edit('environment3d.js',[
 ("const d=Math.max(0,x-shore(z,side));return -.16+Math.min(d,9)*.078+Math.min(19,Math.max(0,d-9)*.060)*(0.72+.22*Math.sin(z*Math.PI*4/length)+.06*Math.sin(z*Math.PI*12/length))",
 """const d=Math.max(0,x-shore(z,side)),phase=side*1.52;
 const contour=.64+.18*Math.sin(z*.014+phase)+.12*Math.sin(z*.043+phase)+.06*Math.cos(z*.085);
 return -.18+Math.min(d,5.5)*(.105+contour*.045)+Math.min(65,Math.max(0,d-5.5))*(.019+contour*.045)
  +Math.min(145,Math.max(0,d-35))*(.025+contour*.056)"""),
 ("uv.push(x/32,z/32)","uv.push(x/9,z/9)"),
 ("roughness:.95,color:0x172a1b","roughness:.95,color:0x8e9782"),
 ("float bankMix=1.0-smoothstep(0.08,.72,vBank);diffuseColor*=mix(texture2D(map,vMapUv),texture2D(shoreMap,vMapUv)*vec4(.16,.22,.16,1.),bankMix);",
 """float mixNoise=.56+.25*sin(vMapUv.y*1.8+.4*sin(vMapUv.x*2.7))+.13*cos(vMapUv.x*4.+vMapUv.y*.8);
 float bankMix=1.0-smoothstep(.35,2.1+mixNoise*3.4,vBank);
 vec4 forest=texture2D(map,vMapUv);
 vec4 stones=texture2D(shoreMap,vMapUv*1.42);
 diffuseColor*=mix(forest*vec4(.87,.98,.79,1.),stones*vec4(.88,.84,.72,1.),bankMix);
 diffuseColor.rgb*=mix(.53,1.0,smoothstep(.12,1.0,vBank))*(.84+.24*mixNoise);"""),
 ("const treeCount=4800,nearLimit=6,nearRange=140","const treeCount=a.compact?3600:5600,nearLimit=a.compact?6:15,nearRange=a.compact?140:175"),
 ("d=.7+random(i*3+2)**2.6*170","d=1.4+(1.4+.68*Math.sin(z*.014+side*2.4))+random(i*3+2)**2.15*166"),
 ("const rockCount=150","const rockCount=a.compact?120:290"),
 ("const z=random(i*11+9)*length,side=i%2?-1:1,x=side*(shore(z,side)-.5+random(i*11+10)*3),size=.55+random(i*11+11)*1.6;",
 """const cluster=Math.floor(i/6),side=cluster%2?-1:1;
  const z=wrap(random(cluster*11+9)*length+(random(i*11+4)-.5)*14);
  const x=side*(shore(z,side)-.38+random(i*11+10)*5.85);
  const size=.28+random(i*11+11)**2*(a.compact?1.9:4.15);"""),
 ("dummy.position.set(r.x,r.y,wrap(r.z-distance+length/2)-length/2);dummy.rotation.set(0,r.yaw,0);dummy.scale.setScalar(r.size);",
  "const relative=wrap(r.z-distance+length/2)-length/2;if(relative<-(a.compact?55:100)||relative>(a.compact?210:390))continue;dummy.position.set(r.x,r.y,relative);dummy.rotation.set(0,r.yaw,0);dummy.scale.setScalar(r.size);"),
])
edit('scene3d.js',[
 (" const hdr=await new RGBELoader().loadAsync(new URL('media/lake-light.hdr',here).href);"," const compact=vr&&!vrDetail;\n const hdr=await new RGBELoader().loadAsync(new URL(compact?'media/lake-light.hdr':'media/survey/sky.hdr',here).href);"),
 (" const photos=await loadPhotoAssets();"," const photos=await loadPhotoAssets({compact});"),
 (" const compact=vr&&!vrDetail;\n const riverRoutes"," const riverRoutes"),
 ("textureWidth:vr?256:1024,textureHeight:vr?256:768,reflection:!vr","textureWidth:vr?768:1600,textureHeight:vr?512:1024,reflection:!compact"),
 ("{stereo:vr,compact}","{stereo:compact,compact}"),
 ("scene.fog.density=urban ? (london?.00185:.00175) : .00014;","scene.fog.density=urban ? (london?.00122:.00116) : .00014;"),
])
edit('water-shader.js',[
 ("mix(1.,3.55,river)","mix(1.,2.74,river)"),
 ("mix(.045,.037,river)","mix(.046,.032,river)"),
 ("mix(.080,.045,river)","mix(.080,.038,river)"),
 ("reflectionValidity*mix(.80,.70,smoothstep(25.,110.,distance))","reflectionValidity*mix(.93,.87,smoothstep(25.,130.,distance))"),
 ("mix(1.,.79,river)","mix(1.,.94,river)"),
])
edit('../vr/vr.js',[
 ("parameters.get('quality')==='detail'?'detail':'balanced'","parameters.get('quality')==='balanced'?'balanced':'detail'"),
])
