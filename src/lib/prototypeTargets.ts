import {isDeviceScreen,type Element,type Project} from './model';
import {subtreeIds} from './documentTree';

export type PrototypeTarget={pageId:string;frameId?:string;name:string;frame?:Element};
/** Enumerate explicit device frames and legacy page screens independently of editor pages. */
export function prototypeTargets(project:Project):PrototypeTarget[]{
 return project.screens.flatMap(page=>{
  const frames=page.elements.filter(element=>element.frameShape&&element.frameRole==='screen');
  const explicit=frames.map(frame=>({pageId:page.id,frameId:frame.id,name:`${page.name} / ${frame.name}`,frame}));
  // Only pre-frame documents retain a page-level screen target.
  return [...(isDeviceScreen(page)&&page.frameMode!=='none'?[{pageId:page.id,name:page.name}]:[]),...explicit];
 });
}
export function findPrototypeTarget(project:Project,pageId:string,frameId?:string):PrototypeTarget|undefined{
 const targets=prototypeTargets(project).filter(target=>target.pageId===pageId);return targets.find(target=>target.frameId===frameId)||(!frameId&&targets.length===1?targets[0]:undefined);
}
export function frameMembers(project:Project,target:PrototypeTarget):Element[]{
 const page=project.screens.find(item=>item.id===target.pageId);if(!page)return[];
 if(!target.frameId)return page.elements.filter(item=>!item.designOnly);
 const ids=subtreeIds(page.elements,[target.frameId]);return page.elements.filter(item=>item.id!==target.frameId&&ids.has(item.id)&&!item.designOnly);
}
