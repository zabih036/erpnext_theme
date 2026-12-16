#!/usr/bin/env node
"use strict";
// Exercise the real frappe-datatable package used by Frappe v16, not
// merely simulated row dimensions. Run with the system Chromium in CI.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright");
const root = path.join(__dirname, "..");
const read = name => fs.readFileSync(path.join(root,name),"utf8");
const css = require("./browser_assets");
const dtRoot = path.dirname(require.resolve("frappe-datatable/package.json"));
const dtAsset = name=>path.join(dtRoot,"dist",name);
const widthRepair = read("saas_theme/public/reports/columns.js");
async function check(browser, {count, cellHeight, nativeView=false, direction="ltr", width=900, dark=false}) {
    const page = await browser.newPage({viewport:{width,height:720}});
    try {
        await page.setContent('<!doctype html><html dir="'+direction+'"'+(dark?' data-theme="dark"':'')+'><head></head><body><div class="page-container '+(nativeView?'report-view':'')+'" id="'+(nativeView?'native-report':'page-query-report')+'"><div class="'+(nativeView?'datatable-wrapper':'report-wrapper')+'" id="report"></div></div></body></html>');
        await page.addStyleTag({path:dtAsset("frappe-datatable.css")});
        await page.addStyleTag({content:css});
        await page.addStyleTag({content:"body{margin:0;font:14px Arial;} #report{max-width:calc(100vw - 40px);}"});
        await page.addScriptTag({path:require.resolve("sortablejs/Sortable.min.js")});
        await page.addScriptTag({path:dtAsset("frappe-datatable.js")});
        await page.evaluate(({count,cellHeight,direction,nativeView})=>{
            const columns = Array.from({length:14},(_,i)=>({name:i===0?"Average Rate (Balance Stock)":i===1?"Item Group":"Column "+i,width:i===0?100:145,editable:false}));
            const data = Array.from({length:count},(_,r)=>columns.map((_,c)=>"Row "+(r+1)+" / "+(c+1)));
            if (!nativeView) {
                columns[2].width = 90;
                for (const row of data) row[2] = "16-12-2026 23:45:59";
            }
            window.dt = new DataTable(document.querySelector("#report"),{columns,data,cellHeight,direction,layout:"fixed",inlineFilters:true,checkboxColumn:nativeView,showTotalRow:false});
        },{count,cellHeight,direction,nativeView});
        await page.waitForFunction(()=>document.querySelector(".dt-scrollable .dt-row .dt-cell__content"));
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await page.addScriptTag({content:widthRepair+"\nwindow.fitReportColumnWidths=window.saas_theme.reportColumns.fit;"});
        if (!nativeView) {
            const fitted=await page.evaluate(()=>{
                const columns=window.dt.datamanager.getColumns();
                const col=columns.find(c=>c.name==="Average Rate (Balance Stock)");
                const manual=columns.find(c=>c.name==="Item Group");
                window.dt.resizedColumnWidths.set(manual.id,manual.width);
                const old=col.width, oldManual=manual.width;
                window.fitReportColumnWidths(window.dt);
                const result={old,width:col.width,manual:manual.width,oldManual};
                window.fitReportColumnWidths(window.dt);
                result.stable=col.width;
                return result;
            });
            assert.ok(fitted.width>fitted.old && fitted.width>=240,"long report header must fit: "+JSON.stringify(fitted));
            assert.equal(fitted.width,fitted.stable,"no repeated width changes");
            assert.equal(fitted.manual,fitted.oldManual,"manual column width must remain unchanged");
        }
        if (!nativeView) {
            // The same header survives an async update to the final visible
            // identifier. Fit it without waiting for a route or filter change.
            const date = page.locator(".dt-scrollable .dt-cell--col-3 .dt-cell__content").first();
            assert.ok(await date.evaluate(cell => cell.scrollWidth <= cell.clientWidth + 1), "complete timestamp");
            const id = page.locator(".dt-scrollable .dt-cell--col-4 .dt-cell__content").last();
            await id.evaluate(cell => {
                cell.innerHTML = '<a style="padding-inline-start:22px">MAT-STE-2026-123456789012345</a>';
            });
            await page.waitForFunction(() => {
                const cell = [...document.querySelectorAll(".dt-scrollable .dt-cell--col-4 .dt-cell__content")].at(-1);
                return cell?.querySelector("a") && cell.scrollWidth <= cell.clientWidth + 1;
            }, null, {timeout:2500});
            const after = await id.evaluate(cell => cell.clientWidth);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert.equal(await id.evaluate(cell => cell.clientWidth), after, "no width drift on remeasurement");
        }
        let info=await page.evaluate(()=>{
            const s=document.querySelector(".dt-scrollable");
            const r=s.querySelector(".dt-row"), c=r.querySelector(".dt-cell"), content=c.querySelector(".dt-cell__content");
            return {row:r.getBoundingClientRect().height,cell:c.getBoundingClientRect().height,content:content.getBoundingClientRect().height, client:s.clientHeight, scroll:s.scrollHeight, horizontal:s.scrollWidth>s.clientWidth, nativeHeight:window.dt.options.cellHeight};
        });
        assert.ok(info.horizontal,"fixture must overflow horizontally");
        assert.ok(Math.abs(info.row-cellHeight)<=1 && Math.abs(info.cell-cellHeight)<=1 && info.content<=cellHeight+1,"native virtual rows must match the render height: "+JSON.stringify(info));
        await page.evaluate(({direction})=>{
            const s=document.querySelector(".dt-scrollable"); s.scrollLeft=direction==="rtl"?-s.scrollWidth:s.scrollWidth; s.scrollTop=s.scrollHeight;
        },{direction});
        await page.waitForFunction(count=>!!document.querySelector(".dt-scrollable .dt-row-"+(count-1)),count);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        info=await page.evaluate(count=>{
            const s=document.querySelector(".dt-scrollable"), r=s.querySelector(".dt-row-"+(count-1));
            const sr=s.getBoundingClientRect(), rr=r.getBoundingClientRect();
            const scrollerBottom=sr.top+s.clientTop+s.clientHeight;
            return {rowTop:rr.top,rowBottom:rr.bottom, viewportTop:sr.top+s.clientTop,viewportBottom:scrollerBottom,clearance:scrollerBottom-rr.bottom,scrollTop:s.scrollTop,scrollHeight:s.scrollHeight,clientHeight:s.clientHeight,scrollLeft:s.scrollLeft};
        },count);
        assert.ok(info.rowTop>=info.viewportTop-1 && info.rowBottom<=info.viewportBottom+1,"last row must be fully visible: "+JSON.stringify(info));
        assert.ok(Math.abs(info.scrollLeft)>0,"horizontal scrolling remains usable");
        // Compare the native header/filter geometry with the exact previous
        // theme cascade. The standalone DataTable does not include Frappe's
        // Desk CSS and can have a pre-existing width difference.
        const geometry=()=>page.evaluate(()=>{
            const h=document.querySelector(".dt-row-header .dt-cell[data-col-index='1']");
            const f=document.querySelector(".dt-row-filter .dt-cell[data-col-index='1']");
            return h&&f ? [h.getBoundingClientRect().width,f.getBoundingClientRect().width] : null;
        });
        const current=await geometry();
        // Remove the entire new layer, including its nested comments.
        const report=read("saas_theme/public/reports/datatable.css");
        const newLayer=report.slice(report.indexOf("/* REPORT SCROLL VIEWPORT"));
        assert.ok(newLayer.length>100);
        const oldStyle=await page.addStyleTag({content:css.replace(newLayer,"")});
        const fixedStyle=await page.evaluateHandle(()=>Array.from(document.querySelectorAll("style")).find(s=>s.textContent.includes("REPORT SCROLL VIEWPORT")));
        await fixedStyle.evaluate(s=>s.disabled=true);
        const previous=await geometry();
        await fixedStyle.evaluate(s=>s.disabled=false);
        await oldStyle.evaluate(s=>s.remove());
        if(current&&previous) assert.ok(current.every((v,i)=>Math.abs(v-previous[i])<2),"header/filter widths must not change: "+JSON.stringify({current,previous}));
        console.log("Report viewport passed:",JSON.stringify({count,cellHeight,nativeView,direction,width,dark,clearance:info.clearance}));
    } finally {await page.close();}
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
    try {
        for(const opts of [
            {count:1,cellHeight:33},
            {count:2,cellHeight:33,width:480,direction:"rtl",dark:true},
            {count:80,cellHeight:33},
            {count:1,cellHeight:35,nativeView:true},
            {count:80,cellHeight:35,nativeView:true},
            {count:3,cellHeight:48}
        ]) await check(browser,opts);
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
