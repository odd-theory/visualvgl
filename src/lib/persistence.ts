import {deleteDB,openDB} from 'idb';
import {Project,parseProject} from './model';
let dbPromise:ReturnType<typeof openDB>|undefined;
const getDb=()=>dbPromise??(dbPromise=openDB('visualvgl-local',1,{upgrade(db){db.createObjectStore('projects');}}));
export async function readSavedProject():Promise<unknown>{const db=await getDb();return db.get('projects','active');}
export async function saveProject(project:Project){const db=await getDb();await db.put('projects',project,'active');}
export async function loadProject():Promise<Project|null>{const db=await getDb();const value=await db.get('projects','active');if(!value)return null;try{const project=parseProject(value);await db.put('projects',project,'active');return project}catch{throw new Error('The saved project could not be validated. Its data has been preserved in local storage.');}}
export async function clearProjectStorage(){if(dbPromise){const db=await dbPromise;db.close();dbPromise=undefined;}await deleteDB('visualvgl-local');}
