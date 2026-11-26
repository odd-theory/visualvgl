import {describe,expect,it} from 'vitest';
import {parseProject,ProjectSchema,starterProject} from './model';

describe('portable project schema',()=>{
 it('migrates version 1 projects without losing their geometry',()=>{
  const legacy=structuredClone(starterProject) as unknown as Record<string,unknown>;legacy.schemaVersion=1;
  const result=parseProject(legacy);expect(result.schemaVersion).toBe(2);expect(result.screens[0].elements[0].x).toBe(145);expect(result.screens[0].elements[0].locked).toBe(false);expect(result.screens[0].elements[0].scaleX).toBe(1);
 });
 it('rejects malformed untrusted project JSON',()=>{
  expect(()=>parseProject({schemaVersion:2,screens:'not an array'})).toThrow();
 });
 it('rejects cyclic or dangling group parents before they reach the renderer',()=>{
  const project=structuredClone(starterProject);project.screens[0].elements[0].parentId='missing';expect(ProjectSchema.safeParse(project).success).toBe(false);project.screens[0].elements[0].parentId=project.screens[0].elements[0].id;project.screens[0].elements[0].type='group';expect(ProjectSchema.safeParse(project).success).toBe(false);
 });
 it('accepts typed enum variables and rejects duplicate variable names',()=>{
  const project=structuredClone(starterProject);project.variables.push({name:'mode',type:'enum',value:'Drive',options:['Park','Drive']});expect(ProjectSchema.safeParse(project).success).toBe(true);project.variables.push({...project.variables[1]});expect(ProjectSchema.safeParse(project).success).toBe(false);
 });
});
