import {Interaction,InteractionAction,InteractionTrigger,Project,Variable} from './model';
import {findPrototypeTarget} from './prototypeTargets';

export type RuntimeEffect={type:'callback';name:string}|{type:'playSound';assetId:string}|{type:'gpio';pin:number;value:boolean}|{type:'hardwareEvent';name:string};
export type InteractionResult={project:Project;navigateTo:string|null;navigateFrameId?:string;effects:RuntimeEffect[];diagnostics:string[]};
const compare=(left:Variable['value'],operator:string,right:Variable['value'])=>{
 if(operator==='eq')return left===right;if(operator==='neq')return left!==right;
 if(typeof left!=='number'||typeof right!=='number')return false;
 if(operator==='gt')return left>right;if(operator==='gte')return left>=right;if(operator==='lt')return left<right;return left<=right;
};
const valueMatches=(variable:Variable,value:Variable['value'])=>typeof variable.value===typeof value&&(variable.type!=='integer'||typeof value==='number'&&Number.isInteger(value)&&value>=-2147483648&&value<=2147483647)&&(typeof value!=='string'||!value.includes('\0')&&new TextEncoder().encode(value).length<=255)&&(variable.type!=='enum'||typeof value==='string'&&!!variable.options?.includes(value));

/** Execute a validated interaction without dynamic evaluation or device-side assumptions. */
export function executeInteractions(project:Project,screenId:string,elementId:string,trigger:InteractionTrigger):InteractionResult{
 let next=project,navigateTo:string|null=null,navigateFrameId:string|undefined;const effects:RuntimeEffect[]=[],diagnostics:string[]=[];
 const screen=project.screens.find(item=>item.id===screenId),element=screen?.elements.find(item=>item.id===elementId);if(!element)return{project,navigateTo,effects,diagnostics:['Interaction source element does not exist.']};
 const flows:Interaction[]=element.interactions||[];
 for(const flow of flows){
  if(flow.trigger!==trigger||!flow.conditions.every(condition=>{const variable=next.variables.find(item=>item.name===condition.variable);return variable&&compare(variable.value,condition.operator,condition.value)}))continue;
  for(const action of flow.actions){const result=applyAction(next,screenId,action);next=result.project;if(result.navigateTo){navigateTo=result.navigateTo;navigateFrameId=result.navigateFrameId}effects.push(...result.effects);diagnostics.push(...result.diagnostics)}
 }
 return{project:next,navigateTo,navigateFrameId,effects,diagnostics};
}
function applyAction(project:Project,screenId:string,action:InteractionAction):InteractionResult{
 const result:InteractionResult={project,navigateTo:null,effects:[],diagnostics:[]};
 if(action.type==='navigate'){const target=findPrototypeTarget(project,action.screenId,action.frameId);if(target){result.navigateTo=target.pageId;result.navigateFrameId=target.frameId}else result.diagnostics.push(`Navigation target ${action.screenId} does not exist or is ambiguous.`)}
 else if(action.type==='setVariable'||action.type==='toggleVariable'){
  const variable=project.variables.find(item=>item.name===action.variable);if(!variable){result.diagnostics.push(`Variable ${action.variable} does not exist.`);return result}
  const value=action.type==='toggleVariable'?(typeof variable.value==='boolean'?!variable.value:undefined):action.value;
  if(value===undefined||!valueMatches(variable,value)){result.diagnostics.push(`Action value does not match the type of ${action.variable}.`);return result}
  result.project={...project,variables:project.variables.map(item=>item.name===variable.name?{...item,value}:item)};
 }else if(action.type==='setVisibility'){
  if(!project.screens.find(screen=>screen.id===screenId)?.elements.some(element=>element.id===action.elementId)){result.diagnostics.push(`Visibility target ${action.elementId} does not exist.`);return result}
  result.project={...project,screens:project.screens.map(screen=>screen.id===screenId?{...screen,elements:screen.elements.map(element=>element.id===action.elementId?{...element,visible:action.visible}:element)}:screen)};
 }else if(action.type==='callback')result.effects.push({type:'callback',name:action.name});
 else if(action.type==='playSound')result.effects.push({type:'playSound',assetId:action.assetId});
 else if(action.type==='gpio')result.effects.push({type:'gpio',pin:action.pin,value:action.value});
 else result.effects.push({type:'hardwareEvent',name:action.name});
 return result;
}
