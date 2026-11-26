'use client';

function pickerColor(value:string){
 const match=value.trim().match(/^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i);
 if(!match)return '#000000';
 const hex=match[1].slice(0,6);
 return hex.length===3?`#${[...hex].map(char=>char+char).join('')}`:`#${hex}`;
}

export function ColorField({value,onChange,compact=false}:{value:string;onChange:(value:string)=>void;compact?:boolean}){
 return <div className={`color-field${compact?' compact':''}`}>
  <input aria-label="Choose color" type="color" value={pickerColor(value)} onChange={event=>onChange(event.target.value)} />
  <input aria-label="Color value" className="field" value={value} onChange={event=>onChange(event.target.value)} spellCheck={false}/>
 </div>;
}
