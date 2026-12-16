#!/usr/bin/env node
"use strict";
/* Runtime smoke test: native Awesomplete UL must escape clipping in both
   modal and expanded-grid overlays, then be restored without cloning. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const code = fs.readFileSync(path.join(__dirname,
	"../saas_theme/public/overlays/link_suggestions.js"), "utf8");
new vm.Script(code);

class ClassList {
	constructor() { this.set = new Set(); }
	add(...values) {values.forEach(value => this.set.add(value));}
	remove(...values) {values.forEach(value => this.set.delete(value));}
	contains(value) {return this.set.has(value);}
}
class FakeNode {
	constructor(name = "DIV") {
		this.nodeName=name;
		this.nodeType=name === "#comment" ? 8 : 1;
		this.children=[];
		this.parentNode=null;
		this.isConnected=true;
		this.classList=new ClassList();
		this.attrs={};
		this.style={
			values:{},setProperty(k,v,priority){this.values[k]=[v,priority];},
		};
		this.hidden=false;
		this.scrollHeight=180;
		this.rect={left:90,top:145,bottom:179,right:340,width:250,height:34};
	}
	appendChild(node) {
		if(node.parentNode) node.parentNode.removeChild(node);
		this.children.push(node);node.parentNode=this;node.isConnected=true;
		return node;
	}
	insertBefore(node,marker) {
		if(node.parentNode) node.parentNode.removeChild(node);
		const n=this.children.indexOf(marker);
		assert.ok(n>=0,"marker belongs to parent");
		this.children.splice(n,0,node);node.parentNode=this;node.isConnected=true;
		return node;
	}
	removeChild(node){const n=this.children.indexOf(node);if(n>=0)this.children.splice(n,1);node.parentNode=null;return node;}
	remove(){this.parentNode?.removeChild(this);this.isConnected=false;}
	setAttribute(k,v){this.attrs[k]=v;}
	getAttribute(k){return Object.hasOwn(this.attrs,k)?this.attrs[k]:null;}
	removeAttribute(k){delete this.attrs[k];}
	hasAttribute(k){return Object.hasOwn(this.attrs,k);}
	matches(selector){
		if (selector === ":popover-open") return !!this.popoverOpen;
		return this.nodeName==="UL" && (selector.includes("ul")||selector.includes("listbox"));
	}
	showPopover(){this.popoverOpen=true;}
	hidePopover(){this.popoverOpen=false;}
	getBoundingClientRect(){return this.rect;}
	closest(selector){return this.nodeName==="UL" && selector.includes(".awesomplete") ? this.parentNode : null;}
	contains(node){return this.children.includes(node);}
	querySelector(){return null;}
	get firstElementChild(){return this.children[0] || null;}
}
class HTMLInputElementMock extends FakeNode {
	constructor(surface, type="Link", inline=false){
		super("INPUT");this.surface=surface;this.fieldtype=type;this.inline=inline;
		this.wrapper=null;this.control=null;this.awesomplete=null;
	}
	closest(selector){
		if(selector.includes("form-grid .editable-row"))return this.inline?{isConnected:true}:null;
		if(selector.includes(".modal.show"))return this.surface.nodeName==="MODAL"?this.surface:null;
		if(selector.includes(".form-in-grid"))return this.surface.nodeName==="EDITOR"?this.surface:null;
		if(selector.includes(".frappe-control[data-fieldtype"))return ["Link","Dynamic Link","Autocomplete"].includes(this.fieldtype)?this.control:null;
		if(selector === ".form-page")return this.surface.nodeName==="FORM"?this.surface:null;
		if(selector.includes(".awesomplete"))return this.wrapper;
		if(selector.includes(".control-input-wrapper"))return this.control;
		return null;
	}
}
const events=new Map(),queue=[],timeout=[];
const body=new FakeNode("BODY");
const modal=new FakeNode("MODAL");
const editor=new FakeNode("EDITOR");
modal.querySelector=()=>null;
editor.querySelector=()=>null;
modal.rect={left:47,top:32,bottom:600,right:620,width:573,height:568};
editor.rect={left:47,top:10,bottom:685,right:670,width:623,height:675};

function setupField(surface,type="Link",inline=false){
	const control=new FakeNode("CONTROL"),wrapper=new FakeNode("WRAPPER");
	const input=new HTMLInputElementMock(surface,type,inline);
	input.control=control;input.wrapper=wrapper;
	const ul=new FakeNode("UL");
	ul.attrs.id="list-"+type+"-"+surface.nodeName;
	// Native Awesomplete begins hidden and reveals the same UL on results.
	ul.attrs.hidden="";
	input.attrs["aria-controls"]=ul.attrs.id;
	input.awesomplete=ul;
	control.fieldobj={input,awesomplete:{ul}};
	wrapper.appendChild(ul);control.appendChild(wrapper);
	surface.appendChild(control);
	return {input,ul,wrapper,control,surface};
}
const dialogField=setupField(modal);
const gridField=setupField(editor,"Dynamic Link");
const nestedExpandedItemField=setupField(editor,"Link",true);
// A true inline cell is outside .form-in-grid and must remain owned by v7.
const inlineField=setupField(new FakeNode("GRID"),"Link",true);
const outside=new HTMLInputElementMock(new FakeNode("NORMAL"),"Link");

const formField=setupField(new FakeNode("FORM"));
const all=[dialogField,gridField,nestedExpandedItemField,inlineField,formField];
modal.querySelectorAll=()=>[dialogField.input];
editor.querySelectorAll=()=>[gridField.input,nestedExpandedItemField.input];
const doc={
	body,readyState:"loading",
	documentElement:{clientWidth:900,clientHeight:750},
	activeElement:null,
	addEventListener(name,listener){events.set(name,listener);},
	getElementById(id){return all.find(f=>f.ul.attrs.id===id)?.ul || null;},
	querySelectorAll(selector) {
		assert.ok(selector.includes(".form-in-grid") && selector.includes(".modal.show"));
		return [modal,editor];
	},
	createComment(){return new FakeNode("#comment");},
};
const $=()=>({on(){}});
let mutationObserver;
const win={
	visualViewport:{width:900,height:750,offsetLeft:0,offsetTop:0,
		addEventListener(name,listener){events.set("visual:"+name,listener);}},
	innerWidth:900,innerHeight:750,MutationObserver:class{
		constructor(cb){this.cb=cb;mutationObserver=this;}
		observe(){}
	},
	getComputedStyle(node){return {display:node.hasAttribute("hidden")?"none":"block",visibility:"visible",zIndex:node===modal?"20000":node===editor?"12010":"auto"};},
	addEventListener(name,listener){events.set("window:"+name,listener);},
};
const windowContext={window:win,document:doc,Element:FakeNode,HTMLInputElement:HTMLInputElementMock,
	MutationObserver:win.MutationObserver,
	requestAnimationFrame(fn){queue.push(fn);return queue.length;},
	setTimeout(fn){timeout.push(fn);},queueMicrotask(fn){Promise.resolve().then(fn);},
	console};
vm.runInNewContext(code,windowContext);
assert.equal(win.__stOverlayLinkSuggestions,true);
function flush(){
	for(let pass=0;pass<5 && queue.length;pass++){
		const jobs=queue.splice(0);jobs.forEach(fn=>fn());
	}
}
function signal(name,target){events.get(name)({target});}
async function opened(f){
	doc.activeElement=f.input;
	delete f.ul.attrs.hidden;
	signal("awesomplete-open",f.input);
	await Promise.resolve();
	flush();
}
async function run(){
	assert.ok(events.has("awesomplete-close"),"close listener registered");
	assert.ok(events.has("focusin"),"focus listener registered");
	assert.ok(events.has("input"),"input listener registered");
	events.get("DOMContentLoaded")();
	assert.ok(mutationObserver,"native list visibility observer started");
	await opened(dialogField);
	assert.equal(dialogField.ul.parentNode,body,"modal UL is body portaled");
	assert.equal(dialogField.ul.style.values["z-index"][0],"20010","popup is above the actual modal");
	assert.equal(dialogField.ul.style.values["position"][0],"fixed");
	assert.equal(dialogField.ul.style.values["left"][1],"important");
	assert.equal(dialogField.ul.style.values["max-height"][0],"300px");
	assert.equal(win.saas_theme.overlay_link_diagnostics().open_portals,1);
	const original=dialogField.ul;
	dialogField.ul.attrs.hidden="";
	signal("awesomplete-close",dialogField.input);
	assert.equal(dialogField.ul.parentNode,dialogField.wrapper,"modal UL restored");
	assert.equal(dialogField.wrapper.children[0],original,"same UL (not cloned)");
	assert.equal(win.saas_theme.overlay_link_diagnostics().open_portals,0);
	assert.equal(dialogField.ul.getAttribute("style"),null,"temporary popup positioning must not persist after close");
	await opened(gridField);
	assert.equal(gridField.ul.parentNode,body,"expanded row UL escapes clipped grid body");
	assert.equal(gridField.ul.style.values["z-index"][0],"15020","grid UL is below real dialogs");
	assert.equal(win.saas_theme.overlay_link_diagnostics().surfaces[0],"grid-editor");
	// Item suggestions can arrive while the editor is still being opened.
	// The exact same body UL must enter the browser top layer when
	// the editor does, without losing option handlers.
	editor.popoverOpen=true;
	doc.activeElement=gridField.input;
	signal("focusin",gridField.input);
	flush();
	assert.equal(gridField.ul.parentNode,body,
		"pending Link list upgrades to an independent body top-layer popup");
	assert.equal(gridField.ul.matches(":popover-open"),true);
	editor.popoverOpen=false;
	signal("focusin",gridField.input);
	flush();
	assert.equal(gridField.ul.parentNode,body,
		"legacy overlay path remains available for non-popover dialogs");
	gridField.ul.attrs.hidden="";
	flush();
	signal("awesomplete-close",gridField.input);
	assert.equal(gridField.ul.parentNode,gridField.wrapper,"hidden grid suggestions return to field");
	// The original UL must escape the transformed/clipped editor ancestry
	// while the native input and option handlers remain unchanged.
	editor.popoverOpen=true;
	await opened(gridField);
	assert.equal(gridField.ul.parentNode,body,
		"native editor's Link list must be moved to body and promoted");
	assert.equal(gridField.ul.matches(":popover-open"),true,
		"Item options must open in a second native top layer");
	assert.equal(gridField.ul.getAttribute("popover"),"manual");
	assert.equal(gridField.ul.style.values.margin[0],"0","popover must not auto-center");
	assert.equal(gridField.ul.style.values.width[0],"250px","use the real input width");
	assert.equal(gridField.ul.style.values.left[0],"90px","use viewport input coordinates");
	Object.assign(win.visualViewport,{width:300,height:210,offsetLeft:80,offsetTop:10});
	events.get("visual:resize")();
	flush();
	assert.equal(gridField.ul.style.values.top[0],"20px","flip above field when keyboard opens");
	assert.equal(gridField.ul.style.values["max-height"][0],"120px");
	Object.assign(win.visualViewport,{width:900,height:750,offsetLeft:0,offsetTop:0});
	events.get("visual:scroll")();
	flush();
	assert.equal(gridField.ul.style.values.top[0],"184px","return under the field");
	gridField.ul.attrs.hidden="";
	signal("awesomplete-close",gridField.input);
	assert.equal(gridField.ul.parentNode,gridField.wrapper);
	assert.equal(gridField.ul.matches(":popover-open"),false);
	assert.equal(gridField.ul.getAttribute("popover"),null,
		"restoring suggestions must not leave stale popover attributes");
	editor.popoverOpen=false;
	// The Purchase Invoice Item field can open before Frappe has finished
	// moving the GridRowForm from an editable table row to <body>. It is
	// an expanded child editor despite having an .editable-row ancestor.
	delete nestedExpandedItemField.input.attrs["aria-controls"];
	await opened(nestedExpandedItemField);
	assert.equal(nestedExpandedItemField.ul.parentNode,body,
		"Item Link suggestions must be portaled even in the editor's initial nested state");
	const pointer={target:{closest:(selector)=>selector.includes("st-overlay-link-suggestions")?nestedExpandedItemField.ul:null},
		preventDefault(){this.prevented=true;},prevented:false};
	events.get("mousedown")(pointer);
	assert.equal(pointer.prevented,true,"Option press keeps Item input focused");
	assert.equal(doc.activeElement,nestedExpandedItemField.input);
	nestedExpandedItemField.ul.attrs.hidden="";
	signal("awesomplete-close",nestedExpandedItemField.input);
	assert.equal(nestedExpandedItemField.ul.parentNode,nestedExpandedItemField.wrapper);
	// The user can type into Item before the async search_link list opens.
	// The native [hidden] mutation must discover that UL even without
	// a second focus event or a separate awesomplete-open callback.
	doc.activeElement=nestedExpandedItemField.input;
	signal("focusin",nestedExpandedItemField.input);
	flush();
	assert.equal(nestedExpandedItemField.ul.parentNode,nestedExpandedItemField.wrapper);
	delete nestedExpandedItemField.ul.attrs.hidden;
	mutationObserver.cb([{
		type:"attributes",target:nestedExpandedItemField.ul,attributeName:"hidden",
	}]);
	flush();
	assert.equal(nestedExpandedItemField.ul.parentNode,body,
		"late search_link results must display above expanded Item editor");
	nestedExpandedItemField.ul.attrs.hidden="";
	signal("awesomplete-close",nestedExpandedItemField.input);
	assert.equal(nestedExpandedItemField.ul.parentNode,nestedExpandedItemField.wrapper);
	doc.activeElement=inlineField.input;
	signal("awesomplete-open",inlineField.input);
	await Promise.resolve();flush();
	assert.equal(inlineField.ul.parentNode,inlineField.wrapper,"existing inline-grid popup owner untouched");
	doc.activeElement=outside;
	flush();
	assert.equal(win.saas_theme.overlay_link_diagnostics().open_portals,0);
	// Purchase Invoice Supplier: normal form list is independent of sticky grid cells.
	await opened(formField);
	assert.equal(formField.ul.parentNode,body);
	assert.equal(formField.ul.style.values["z-index"][0],"1100");
	assert.equal(formField.ul.style.values["left"][0],"90px");
	assert.equal(formField.ul.style.values["width"][0],"250px");
	assert.equal(formField.ul.style.values.margin[0],"0");
	assert.equal(win.saas_theme.overlay_link_diagnostics().surfaces[0],"form");
	doc.activeElement=outside;
	signal("focusin",outside);flush();
	assert.equal(formField.ul.parentNode,formField.wrapper);
	assert.equal(win.saas_theme.overlay_link_diagnostics().open_portals,0);
	console.log("Standard form, modal and expanded child-editor dropdown portal checks passed.");
}
run().catch(error=>{console.error(error);process.exitCode=1;});
