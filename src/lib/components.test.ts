import {describe,expect,it} from 'vitest';
import {starterProject} from './model';
import {createComponentFromSelection,detachComponent,instantiateComponent,propagateComponentChildren,resolveComponentElement} from './components';
import {generateLvgl} from './exporter';

describe('component resolution',()=>{
 it('propagates child default changes while preserving instance edits and identity',()=>{
  const project=structuredClone(starterProject),base=project.screens[0].elements[0];const root={...base,id:'root-a',type:'group' as const,componentId:'c',x:100,y:100};const peer={...root,id:'root-b',x:300,y:100};const child={...base,id:'source-child',x:5,y:6,fill:'#111111',text:'Old',parentId:'definition'};const a={...child,id:'a',x:105,y:106,parentId:'root-a',componentSourceId:child.id,componentInstanceId:root.id};const b={...child,id:'b',x:305,y:106,parentId:'root-b',componentSourceId:child.id,componentInstanceId:peer.id,text:'Custom'};project.screens[0].elements=[root,a,peer,b];project.components=[{id:'c',name:'Example',element:{...root,id:'definition',componentId:undefined,x:0,y:0},elements:[child],properties:{}}];const updated={...child,fill:'#abcdef',text:'New',x:15};const next=propagateComponentChildren(project,'c',root.id,[updated]);const result=next.screens[0].elements.find(item=>item.id==='b')!;expect(result.fill).toBe('#abcdef');expect(result.text).toBe('Custom');expect(result.x).toBe(315);expect(result.id).toBe('b');expect(next.screens[0].elements.find(item=>item.id==='a')!.fill).toBe('#111111');
 });
 it('preserves a selected group and nested children when saving and adding an instance',()=>{
  const project=structuredClone(starterProject),base=project.screens[0].elements[0];const group={...base,id:'group',type:'group' as const,x:10,y:20,w:100,h:80},child={...base,id:'child',parentId:'group',x:20,y:30,w:40,h:20};let index=0;const makeId=()=>`new-${++index}`;const component=createComponentFromSelection([group,child],['group'],'Cluster',makeId);const instance=instantiateComponent(component,200,150,makeId,'Cluster 1');expect(component.elements).toHaveLength(2);expect(component.elements?.find(item=>item.type==='text')?.parentId).toBe(component.elements?.find(item=>item.type==='group')?.id);const groupInstance=instance.find(item=>item.type==='group'&&item.id!==instance[0].id)!;expect(instance.find(item=>item.id!==instance[0].id&&item.type==='text')?.parentId).toBe(groupInstance.id);expect(instance.find(item=>item.type==='text')?.x).toBe(210);
 });
 it('uses definition changes and instance overrides in preview, detach and export',()=>{
  const project=structuredClone(starterProject),button=project.screens[0].elements.find(item=>item.type==='button')!;
  project.components.push({id:'button-component',name:'Button',properties:{},element:{...button,id:'source',fill:'#112233',text:'Source'}});
  button.componentId='button-component';button.overrides={text:'Override'};button.fill='#abcdef';
  const resolved=resolveComponentElement(project,button);expect(resolved.fill).toBe('#112233');expect(resolved.text).toBe('Override');expect(resolved.id).toBe(button.id);
  const detached=detachComponent(project,button);expect(detached.componentId).toBeUndefined();expect(detached.fill).toBe('#112233');expect(detached.text).toBe('Override');
  const source=generateLvgl(project).files['visualvgl_ui.c'];expect(source).toContain('lv_color_hex(0x112233)');expect(source).toContain('"Override"');
 });
});
