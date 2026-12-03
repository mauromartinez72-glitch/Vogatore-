// Sections are laid out in metres from the named crossing.
// Each façade has its own wall height, depth and setback behind the towpath.
export const riverfronts = {
 seine: [
  {name:'Institut de France',bridge:'Pont des Arts',along:4,side:1,width:92,setback:23,parts:[
   {texture:'institut-front',at:0,width:92,height:11,depth:21},
   {texture:'institut-portico',at:0,width:23,height:16,depth:28,top:'dome'},
  ]},
  {name:'École des Beaux-Arts',bridge:'Pont du Carrousel',along:-35,side:1,width:31,setback:19,parts:[
   {texture:'malaquais',at:0,width:31,height:17,depth:16,top:'mansard'},
  ]},
  {name:'Musée d’Orsay',bridge:'Passerelle Léopold-Sédar-Senghor',along:-16,side:1,width:107,setback:19,parts:[
   {texture:'orsay-hall',at:0,width:79,height:21,depth:28,top:'train-shed'},
   {texture:'orsay-clock',at:-44,width:13,height:24,depth:30,top:'mansard'},
   {texture:'orsay-clock',at:44,width:13,height:24,depth:30,top:'mansard'},
  ]},
  {name:'Ministère de l’Europe et des Affaires étrangères',bridge:'Pont des Invalides',along:-101,side:1,width:68,setback:27,parts:[
   {texture:'quai-orsay',at:0,width:68,height:21,depth:26,top:'civic'},
  ]},
  {name:'Front de Seine',bridge:'Pont de Grenelle',along:-210,side:1,width:222,setback:52,parts:[
   {texture:'paris-red',at:66,width:32,height:77,depth:29,offset:22,top:'crown'},
   {texture:'paris-glass',at:11,width:39,height:95,depth:33,offset:27,top:'splayed'},
   {texture:'paris-pale',at:-50,width:27,height:69,depth:31,offset:13,top:'crown'},
   {texture:'paris-pale',at:-99,width:25,height:62,depth:27,offset:39,top:'crown'},
  ], keepFront:true},
 ],
 thames: [
  {name:'Royal Festival Hall',bridge:'Waterloo Bridge',along:-127,side:-1,width:80,setback:19,parts:[
   {texture:'festival-hall',at:0,width:80,height:25,depth:32,top:'festival'},
  ]},
  {name:'Riverfront Houses, Limehouse',bridge:'Tower Bridge',along:2870,side:1,width:63,setback:14,parts:[
   {texture:'limehouse-brick',at:-20,width:23,height:18,depth:16,top:'civic'},
   {texture:'limehouse-stucco',at:1,width:17,height:12,depth:13,offset:-1},
   {texture:'limehouse-brick',at:19,width:16,height:15,depth:12,offset:3,top:'civic'},
  ]},
  {name:'Canary Wharf',bridge:'Tower Bridge',along:3720,side:1,width:260,setback:68,parts:[
   {texture:'canary-dock',at:-93,width:55,height:25,depth:19,offset:-33,top:'civic'},
   {texture:'canary-silver',at:4,width:44,height:158,depth:43,offset:42,top:'pyramid'},
   {texture:'canary-glass',at:-58,width:34,height:113,depth:33,offset:24,top:'crown'},
   {texture:'canary-glass',at:65,width:37,height:122,depth:42,offset:21,top:'splayed'},
   {texture:'canary-dock',at:110,width:49,height:26,depth:21,offset:-28,top:'civic'},
  ]},
 ],
};
