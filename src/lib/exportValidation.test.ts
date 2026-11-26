import {describe,it,expect} from 'vitest';
import {starterProject,parseProject} from './model';
import {validateExport} from './exportValidation';

describe('export preflight',()=>{
 it('identifies missing bindings and unsupported triggers at the affected layer',()=>{
  const project=structuredClone(starterProject),arc=project.screens[0].elements.find(item=>item.type==='arc')!;arc.variable='missing';arc.interactions=[{id:'f',trigger:'timer',conditions:[],actions:[]}];const diagnostics=validateExport(project);expect(diagnostics.map(item=>item.code)).toEqual(expect.arrayContaining(['missing-binding','unsupported-trigger']));expect(diagnostics.every(item=>item.elementId===arc.id)).toBe(true);
 });
 it('preserves prototype positions through the project parser',()=>{
  const project=structuredClone(starterProject);project.screens[0].prototypePosition={x:300,y:250};expect(parseProject(JSON.parse(JSON.stringify(project))).screens[0].prototypePosition).toEqual({x:300,y:250});
 });
});
