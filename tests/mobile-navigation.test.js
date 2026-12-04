import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMobileNavigation} from '../public/mobile-navigation.js';
function setup(mobile=true){
 const nodes=new Map(),events={},classes=new Set();
 const get=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,inert:false,attributes:{},setAttribute(key,v){this.attributes[key]=v;},removeAttribute(key){delete this.attributes[key];},addEventListener(key,fn){this[key]=fn;},focus(){this.focused=true;},querySelector(){return get('selected-board');}});return nodes.get(id);};
 const media={matches:mobile,addEventListener(key,fn){this.change=fn;}};
 const doc={getElementById:get,body:{classList:{toggle(key,value){value?classes.add(key):classes.delete(key);}}},addEventListener(key,fn){events[key]=fn;},querySelector(){return null;}};
 const nav=createMobileNavigation({media,doc,getElement:get});return {nav,get,media,events,classes};
}
test('mobile starts with full menu, collapses after selection and reopens from its tab',()=>{
 const {nav,get,classes}=setup();assert.equal(nav.isOpen,true);assert.ok(classes.has('mobile-menu-open'));assert.equal(get('taskmon-main').inert,true);assert.equal(get('mobile-menu-tab').hidden,true);assert.equal(get('mobile-menu-close').hidden,true);
 nav.close();assert.equal(nav.isOpen,true);
 nav.select();assert.equal(nav.isOpen,false);assert.equal(get('taskmon-main').inert,false);assert.equal(get('taskmon-sidebar').inert,true);assert.equal(get('mobile-menu-tab').hidden,false);assert.equal(get('mobile-menu-tab').attributes['aria-expanded'],'false');
 get('mobile-menu-tab').click();assert.equal(nav.isOpen,true);assert.equal(get('taskmon-sidebar').inert,false);assert.equal(get('mobile-menu-close').hidden,false);
 get('mobile-menu-close').click();assert.equal(nav.isOpen,false);
 nav.reset();assert.equal(nav.isOpen,true);assert.equal(get('mobile-menu-close').hidden,true);
});
test('desktop content stays interactive and resizing to mobile opens the menu',()=>{
 const {nav,get,media,events}=setup(false);assert.equal(get('taskmon-main').inert,false);assert.equal(get('taskmon-sidebar').inert,false);assert.equal(get('mobile-menu-tab').hidden,true);
 nav.select();media.matches=true;media.change();assert.equal(nav.isOpen,true);assert.equal(get('taskmon-main').inert,true);
 events.keydown({key:'Escape'});assert.equal(nav.isOpen,false);
 media.matches=false;media.change();assert.equal(get('taskmon-main').inert,false);assert.equal(get('taskmon-sidebar').inert,false);
});
