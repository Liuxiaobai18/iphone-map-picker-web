"use strict";
// This adapter is included only in the web distribution.
let sessionKey = "";
async function browserAction(op, args = {}) {
    if (op === "load") return {saved:localStorage.getItem("picker.places") || "[]", hasKey:!!sessionKey};
    if (op === "save") { localStorage.setItem("picker.places", args.saved); return true; }
    if (op === "key") { sessionKey = args.key.trim(); return true; }
    const amap = args.provider === "amap";
    if (amap && !sessionKey) throw Error("请先输入本次使用的高德 Web 服务 Key");
    const url = new URL(op === "map" ? "https://restapi.amap.com/v3/staticmap" :
        (amap ? "https://restapi.amap.com/v5/place/text" : "https://photon.komoot.io/api/"));
    const fields = op === "map" ? ["location","size","zoom"] :
        (amap ? ["keywords","page_size"] : ["q","limit","lat","lon"]);
    fields.forEach(field => url.searchParams.set(field,args[field]));
    if (amap) url.searchParams.set("key",sessionKey);
    const response = await fetch(url,{cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error("地图服务暂不可用");
    if (op !== "map") return response.json();
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) throw Error("高德底图加载失败，请检查 Key 和配额");
    return new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error("地图图片读取失败"));
        reader.readAsDataURL(blob);
    });
}
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => { document.getElementById("cacheStatus").textContent = "离线界面已就绪"; })
        .catch(() => { document.getElementById("cacheStatus").textContent = "离线界面未就绪，请联网重新打开"; });
}
