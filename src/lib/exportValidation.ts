import {isDeviceScreen,type Project} from './model';
import {resolveComponentElement} from './components';

export type ExportDiagnostic={severity:'error'|'warning';code:string;message:string;screenId?:string;elementId?:string};

/** Checks behavior that cannot be safely approximated by the current compiler. */
export function validateExport(project:Project):ExportDiagnostic[]{
 const diagnostics:ExportDiagnostic[]=[];
 const report=(code:string,message:string,screenId?:string,elementId?:string)=>diagnostics.push({severity:'error',code,message,screenId,elementId});
 const screens=new Set(project.screens.filter(isDeviceScreen).map(screen=>screen.id));
 const variables=new Map(project.variables.map(variable=>[variable.name,variable]));
 if(project.startScreenId&&!screens.has(project.startScreenId))report('missing-start-screen','The starting screen no longer exists.');
 if(!screens.size)report('missing-screen','Create at least one device screen.');
 for(const screen of project.screens.filter(isDeviceScreen)){
  const elements=new Set(screen.elements.map(element=>element.id));
  for(const original of screen.elements.filter(item=>!item.designOnly)){
   const element=resolveComponentElement(project,original);
   const fail=(code:string,message:string)=>report(code,`${screen.name} / ${element.name}: ${message}`,screen.id,element.id);
   if(original.componentId&&!project.components.some(component=>component.id===original.componentId))fail('missing-component',`Component definition ${original.componentId} does not exist.`);
   if(element.type==='button'&&element.action&&project.screens.some(page=>page.name===element.action&&!isDeviceScreen(page)))fail('missing-target',`Navigation target ${element.action} is an editor page, not a device screen.`);
   if(element.w<=0||element.h<=0)fail('invalid-size','Width and height must be positive.');
   if(element.variable&&!variables.has(element.variable))fail('missing-binding',`Variable ${element.variable} does not exist.`);
   if(element.variable&&variables.has(element.variable)){
    const variable=variables.get(element.variable)!;
    const allowed=element.type==='switch'?['boolean']:element.type==='arc'||element.type==='slider'?['integer','float']:element.type==='text'?['integer','float','boolean']:[];
    if(!allowed.includes(variable.type))fail('unsupported-binding',`${element.type} cannot export a ${variable.type} binding.`);
   }
   for(const flow of element.interactions||[]){
    if(!['tap','press','release','longPress','valueChanged','focus'].includes(flow.trigger))fail('unsupported-trigger',`Trigger ${flow.trigger} cannot be exported.`);
    for(const condition of flow.conditions){const variable=variables.get(condition.variable);if(!variable||!['integer','float','boolean'].includes(variable.type)||typeof condition.value!==typeof variable.value)fail('unsupported-condition',`Condition on ${condition.variable} cannot be exported.`)}
    for(const action of flow.actions){
     if(action.type==='navigate'&&action.frameId)fail('unsupported-frame-navigation','Frame navigation is not yet available in export.');
     if(action.type==='navigate'&&!screens.has(action.screenId))fail('missing-target','Navigation target does not exist.');
     if(action.type==='setVisibility'){const target=screen.elements.find(item=>item.id===action.elementId&&!item.designOnly);if(!target)fail('missing-target','Visibility target does not exist.');else if(target.type==='group'||target.parentId)fail('unsupported-visibility','Visibility actions on groups or grouped layers cannot be exported yet.');else if((target.type==='path'&&(!target.pathNodes||target.pathNodes.length<2))||(target.type==='polygon'&&(!target.polygonPoints||target.polygonPoints.length<3)))fail('unsupported-visibility','Visibility target has no exportable geometry.');}
     if(action.type==='setVariable'){const variable=variables.get(action.variable);if(!variable||!['integer','float','boolean'].includes(variable.type)||typeof action.value!==typeof variable.value)fail('unsupported-action',`Set-variable action on ${action.variable} cannot be exported.`)}
     if(action.type==='toggleVariable'&&variables.get(action.variable)?.type!=='boolean')fail('unsupported-action',`Toggle action requires a boolean variable: ${action.variable}.`);
    }
   }
  }
 }
 return diagnostics;
}
