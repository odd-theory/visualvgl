import {describe,expect,it} from 'vitest';
import {parseProject,starterProject} from './model';
import {findPrototypeTarget,frameMembers,prototypeTargets} from './prototypeTargets';

describe('prototype frame target model',()=>{
 it('distinguishes screen frames from design frames on the same page',()=>{
  const project=parseProject(structuredClone(starterProject)),page=project.screens[0],frame=page.elements.find(item=>item.frameShape)!;page.elements.push({...frame,id:'design-frame',name:'Notes',frameRole:'design'});const targets=prototypeTargets(project);expect(targets).toHaveLength(1);expect(targets[0].frameId).toBe(frame.id);expect(findPrototypeTarget(project,page.id,frame.id)).toBeDefined();expect(findPrototypeTarget(project,page.id,'design-frame')).toBeUndefined();expect(frameMembers(project,targets[0]).some(item=>item.id==='el-title')).toBe(true);
 });
});
