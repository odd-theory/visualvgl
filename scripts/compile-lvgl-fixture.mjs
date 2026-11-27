import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import exporter from '../src/lib/exporter.ts';
import model from '../src/lib/model.ts';

const lvglRoot=resolve(process.env.LVGL_ROOT||'.deps/lvgl');
const fixture=mkdtempSync(join(tmpdir(),'visualvgl-lvgl-fixture-'));
try{
 const project=structuredClone(model.starterProject);
 project.screens.push({id:'settings',name:'Settings',elements:[]});
 project.screens[0].elements.push({id:'compile-path',name:'Compile path',type:'path',x:30,y:40,w:120,h:60,rotation:0,locked:false,scaleX:1,scaleY:1,strokeWidth:2,fill:'#00000000',stroke:'#b5ec64',opacity:1,text:'',fontSize:16,radius:0,visible:true,pathNodes:[{x:0,y:0,inX:0,inY:0,outX:18,outY:0,smooth:true},{x:60,y:55,inX:40,inY:55,outX:75,outY:55,smooth:true},{x:120,y:10,inX:100,inY:10,outX:120,outY:10,smooth:true}]});
 project.screens[0].elements.push({id:'compile-line',name:'Compile line',type:'line',x:160,y:80,w:100,h:40,lineStartX:0,lineStartY:0,lineEndX:100,lineEndY:40,lineCurve:18,lineCap:'round',strokeStyle:'dashed',strokeWidth:3,rotation:0,locked:false,scaleX:1,scaleY:1,fill:'#00000000',stroke:'#ff5050',opacity:1,text:'',fontSize:16,radius:0,visible:true});
 project.screens[0].elements.push({id:'compile-polygon',name:'Compile polygon',type:'polygon',x:20,y:160,w:80,h:70,polygonPoints:[{x:40,y:0},{x:80,y:70},{x:0,y:70}],rotation:0,locked:false,scaleX:1,scaleY:1,strokeWidth:2,fill:'#00000000',stroke:'#87c8ff',opacity:1,text:'',fontSize:16,radius:0,visible:true});
 project.screens[0].elements.push({id:'compile-carousel',name:'Compile wheel',type:'carousel',x:280,y:100,w:150,h:180,rotation:0,locked:false,scaleX:1,scaleY:1,strokeWidth:1,fill:'#20272b',stroke:'#454e52',opacity:1,text:'',fontSize:16,radius:8,visible:true,carouselItems:['Drive','Comfort','Display','Sound'],carouselItemSpacing:38,carouselScaleFalloff:.16,carouselOpacityFalloff:.28});
 project.screens[0].elements.push({...project.screens[0].elements[0],id:'compile-slider',name:'Compile slider',type:'slider',variable:'level'});
 project.screens[0].elements[0].visible=false;
 const compileArc=project.screens[0].elements.find(element=>element.type==='arc');Object.assign(compileArc,{bindingMap:{inputMin:0,inputMax:100,outputMin:0,outputMax:8000,clamp:true},numberFormat:{decimals:1,prefix:'',suffix:' rpm'},arcStartAngle:200,arcEndAngle:35,arcRangeMin:0,arcRangeMax:8000,arcLineWidth:14,arcShowValue:true,arcCap:'round'});
 const button=project.screens[0].elements.find(element=>element.type==='button');
 button.interactions=[{id:'compile-flow',trigger:'tap',conditions:[{variable:'level',operator:'gte',value:10}],actions:[{type:'setVariable',variable:'level',value:75},{type:'navigate',screenId:'settings'},{type:'gpio',pin:4,value:true},{type:'setVisibility',elementId:'el-title',visible:true}]}];
 project.variables.push({name:'mode',type:'enum',value:'Drive',options:['Drive','Park']},{name:'message',type:'string',value:'Ready'},{name:'enabled',type:'boolean',value:true});
 project.screens[0].elements.push({...project.screens[0].elements[0],id:'message-label',name:'Message label',type:'text',variable:'message',visible:true});
 button.interactions[0].conditions.push({variable:'mode',operator:'eq',value:'Drive'});button.interactions[0].actions.push({type:'setVariable',variable:'mode',value:'Park'},{type:'setVariable',variable:'message',value:'Parked'});
 const initialPage=project.screens[0];initialPage.frameMode='none';initialPage.kind='workspace';const frame={id:'frame-home',name:'Home frame',type:'group',frameShape:'circular',frameRole:'screen',designOnly:true,x:0,y:0,w:480,h:480,rotation:0,locked:false,scaleX:1,scaleY:1,strokeWidth:1,fill:'#11161a',stroke:'#50595c',opacity:1,text:'',fontSize:16,radius:0,visible:true};const nextFrame={...frame,id:'frame-next',name:'Next frame',x:600};initialPage.elements=initialPage.elements.map(element=>({...element,parentId:frame.id}));initialPage.elements.unshift(frame,nextFrame);button.interactions[0].actions.push({type:'navigate',screenId:initialPage.id,frameId:nextFrame.id});project.startScreenId=initialPage.id;project.startFrameId=frame.id;
 for(const [name,contents] of Object.entries(exporter.generateLvgl(project).files))writeFileSync(join(fixture,name),contents);
 const compile=spawnSync('clang',['-fsyntax-only','-std=c99','-Wall','-Wextra','-Werror','-DLV_CONF_SKIP','-I',join(lvglRoot,'src'),join(fixture,'visualvgl_ui.c'),join(fixture,'visualvgl_integration.c')],{encoding:'utf8'});
 if(compile.error)throw compile.error;if(compile.status!==0)throw new Error(`${compile.stdout}${compile.stderr}`);
 process.stdout.write('Generated interaction fixture compiles against LVGL 9.2.2 headers with -Wall -Wextra -Werror.\n');
}finally{rmSync(fixture,{recursive:true,force:true})}
