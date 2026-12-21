/* Incremental renderer for game-owned lists with one top-level element per row.
 * Keep unaffected cards, images and board squares mounted during selection.
 * Event handlers on these containers are delegated to the container.
 */
(function(root){
"use strict";
const lists=new WeakMap(),sections=new WeakMap();
function rows(el,values,context=""){
 if(!el)return 0;
 const prev=lists.get(el);
 if(!prev||prev.context!==context||prev.values.length!==values.length||el.children.length!==values.length){
   el.innerHTML=values.join("");lists.set(el,{context,values:values.slice()});return values.length;
 }
 let count=0,template;
 for(let i=0;i<values.length;i++){
   if(prev.values[i]===values[i])continue;
   template??=el.ownerDocument.createElement("template");
   template.innerHTML=values[i];
   const next=template.content.firstElementChild;
   if(!next||template.content.children.length!==1){el.innerHTML=values.join("");count=values.length;break;}
   el.children[i].replaceWith(next);count++;
 }
 if(count)lists.set(el,{context,values:values.slice()});
 return count;
}
// Skip even building HTML for a costly table when its display data is unchanged.
function section(el,key,build){
 if(!el||sections.get(el)===key)return false;
 el.innerHTML=build();sections.set(el,key);return true;
}
root.GameRender={rows,section};
})(typeof window!=="undefined"?window:globalThis);
