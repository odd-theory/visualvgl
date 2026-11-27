import {describe,expect,it} from 'vitest';
import {parseProject,ProjectSchema,starterProject} from './model';

describe('portable project schema',()=>{
 it('migrates version 1 projects without losing their geometry',()=>{
  const legacy=structuredClone(starterProject) as unknown as Record<string,unknown>;legacy.schemaVersion=1;
  const result=parseProject(legacy);expect(result.schemaVersion).toBe(2);expect(result.screens[0].elements.find(element=>element.id==='el-title')!.x).toBe(145);expect(result.screens[0].elements.find(element=>element.id==='el-title')!.locked).toBe(false);expect(result.screens[0].elements.find(element=>element.id==='el-title')!.scaleX).toBe(1);
 });
 it('migrates the old implicit display to a selectable frame layer once',()=>{
  const project=parseProject(structuredClone(starterProject));const frame=project.screens[0].elements[0];expect(frame.frameShape).toBe('circular');expect(frame.designOnly).toBe(true);expect(project.screens[0].frameMode).toBe('none');expect(parseProject(project).screens[0].elements.filter(element=>element.frameShape)).toHaveLength(1);
 });
 it('restores a previously migrated implicit frame as a screen target',()=>{
  const project=parseProject(structuredClone(starterProject)),frame=project.screens[0].elements.find(item=>item.frameShape)!;frame.frameRole=undefined;const reopened=parseProject(project);expect(reopened.screens[0].elements.find(item=>item.id===frame.id)?.frameRole).toBe('screen');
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
