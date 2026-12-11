"use strict";
const el = id => document.getElementById(id);
const native = browserAction;
const note = text => { el("status").textContent = text; };
const map = L.map("map", {zoomControl:false, minZoom:3, maxZoom:19, zoomAnimation:false});
const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
});
const amapCredit = '© <a href="https://www.amap.com/">高德地图</a>';
let source = "osm", point = {lat:22.5431, lng:114.0579}, saved = [], matches = [];
let overlay, timer, imageVersion = 0, searchVersion = 0, hasKey = false, movingToPoint = false;
function showPoint() {
    el("coordinates").textContent = "WGS84　" + point.lat.toFixed(6) + ", " + point.lng.toFixed(6);
}
function go(p, zoom = map.getZoom()) {
    point = {lat:p.lat, lng:p.lng};
    const display = source === "amap" ? eviltransform.wgs2gcj(point.lat, point.lng) : point;
    movingToPoint = true;
    map.setView(display, zoom, {animate:false});
    movingToPoint = false;
    showPoint();
    scheduleImage();
}
function scheduleImage() {
    clearTimeout(timer);
    const version = ++imageVersion;
    if (source !== "amap" || !hasKey) return;
    timer = setTimeout(async () => {
        const c = map.getCenter(), z = map.getZoom(), level = Math.min(17,z-1);
        const factor = 2 ** (z-level-1), size = map.getSize();
        const w = Math.min(1024,Math.ceil(size.x/factor)), h = Math.min(1024,Math.ceil(size.y/factor));
        const center = map.project(c,z), half = L.point(w*factor/2,h*factor/2);
        const bounds = [map.unproject(center.subtract(half),z),map.unproject(center.add(half),z)];
        try {
            const url = await native("map",{provider:source,location:c.lng.toFixed(6)+","+c.lat.toFixed(6),size:w+"*"+h,zoom:String(level)});
            if (version !== imageVersion) return;
            if (overlay) overlay.remove();
            overlay = L.imageOverlay(url,bounds).addTo(map);
        } catch (e) { if (version === imageVersion) note(String(e)); }
    },180);
}
osm.addTo(map);
map.on("moveend", () => {
    if (!movingToPoint) {
        const c = map.getCenter().wrap();
        point = source === "amap" ? eviltransform.gcj2wgs_exact(c.lat,c.lng) : c;
        showPoint();
    }
    scheduleImage();
});
go(point,14);
map.on("click", e => {
    const c = e.latlng.wrap();
    go(source === "amap" ? eviltransform.gcj2wgs_exact(c.lat,c.lng) : c, 19);
});
function options(id, title, items) {
    const select = el(id);
    select.replaceChildren(new Option(title,""));
    items.forEach((item,i) => select.add(new Option(item.name,String(i))));
}
el("source").onchange = () => {
    source = el("source").value;
    ++searchVersion;
    el("results").hidden = true;
    el("keyForm").hidden = source !== "amap";
    note(source === "amap" && !hasKey ? "请输入高德 Web 服务 Key" : "");
    if (overlay) {overlay.remove(); overlay = null;}
    if (source === "osm") {osm.addTo(map); map.attributionControl.removeAttribution(amapCredit);}
    else {osm.remove(); map.attributionControl.addAttribution(amapCredit);}
    go(point);
    requestAnimationFrame(() => map.invalidateSize({pan:false}));
};
el("keyForm").onsubmit = async e => {
    e.preventDefault();
    const key = el("key").value.trim();
    if (!key) return;
    try { await native("key",{key}); hasKey=true; el("key").value=""; note("Key 已用于本次会话"); scheduleImage(); }
    catch (error) {note(String(error));}
};
el("search").onsubmit = async e => {
    e.preventDefault();
    const term = el("term").value.trim(), version = ++searchVersion;
    if (!term) return;
    el("term").blur(); el("results").hidden = true; note("正在搜索…");
    try {
        const data = await native("search", source === "osm"
            ? {provider:source,q:term,limit:"10",lat:String(point.lat),lon:String(point.lng)}
            : {provider:source,keywords:term,page_size:"10"});
        if (version !== searchVersion) return;
        if (source === "osm") {
            matches = data.features.map(f => ({name:[f.properties.name,f.properties.city,f.properties.country].filter(Boolean).join(" · "),
                lat:f.geometry.coordinates[1], lng:f.geometry.coordinates[0]}));
        } else {
            if (data.status !== "1") throw Error("高德搜索失败：" + data.infocode);
            matches = data.pois.filter(p => typeof p.location === "string").map(p => {
                const [lng,lat] = p.location.split(",").map(Number);
                return {name:[p.name,p.adname].filter(Boolean).join(" · "),...eviltransform.gcj2wgs_exact(lat,lng)};
            });
        }
        matches = matches.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        options("results","选择搜索结果",matches);
        el("results").hidden = !matches.length;
        note(matches.length ? "" : "没有找到地点，请加上城市名再试");
    } catch (error) {if (version === searchVersion) note(String(error));}
};
el("results").onchange = () => { if (el("results").value) go(matches[Number(el("results").value)],17); };
el("places").onchange = () => { if (el("places").value) go(saved[Number(el("places").value)],17); };
el("save").onsubmit = async e => {
    e.preventDefault();
    const form = el("save"), button = form.querySelector("button");
    if (button.disabled) return;
    const name = el("name").value.trim() || point.lat.toFixed(5)+", "+point.lng.toFixed(5);
    const next = [{name,lat:point.lat,lng:point.lng},...saved];
    button.disabled = true;
    try { await native("save",{saved:JSON.stringify(next)}); saved=next; options("places","本机收藏",saved); el("name").value=""; note("已收藏"); }
    catch (error) {note(String(error));} finally {button.disabled=false;}
};
new ResizeObserver(() => {
    const keep = {lat:point.lat,lng:point.lng};
    map.invalidateSize({pan:false});
    go(keep);
}).observe(el("map"));
native("load").then(state => {
    hasKey = state.hasKey; saved = JSON.parse(state.saved); options("places","本机收藏",saved);
    if (source === "amap") scheduleImage();
}).catch(e => note(String(e)));
