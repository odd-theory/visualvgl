import {describe,expect,it} from 'vitest';
import {starterProject} from './model';
import {detachComponent,resolveComponentElement} from './components';
import {generateLvgl} from './exporter';

describe('component resolution',()=>{
 it('uses definition changes and instance overrides in preview, detach and export',()=>{
  const project=structuredClone(starterProject),button=project.screens[0].elements.find(item=>item.type==='button')!;
  project.components.push({id:'button-component',name:'Button',properties:{},element:{...button,id:'source',fill:'#112233',text:'Source'}});
  button.componentId='button-component';button.overrides={text:'Override'};button.fill='#abcdef';
  const resolved=resolveComponentElement(project,button);expect(resolved.fill).toBe('#112233');expect(resolved.text).toBe('Override');expect(resolved.id).toBe(button.id);
  const detached=detachComponent(project,button);expect(detached.componentId).toBeUndefined();expect(detached.fill).toBe('#112233');expect(detached.text).toBe('Override');
  const source=generateLvgl(project).files['visualvgl_ui.c'];expect(source).toContain('lv_color_hex(0x112233)');expect(source).toContain('"Override"');
 });
});
