"use client";
import {useEffect,useRef} from "react";
import type {Issue} from "./api";
import {color} from "./api";
type Props={issues:Issue[];heat?:boolean;select?:(id:string)=>void;picker?:boolean;point?:[number,number];onPick?:(lat:number,lng:number)=>void;height?:number};
export default function Map({issues,heat=false,select,picker,point,onPick,height=480}:Props){
 const el=useRef<HTMLDivElement>(null);
 const instance=useRef<any>(null);
 useEffect(()=>{
  if(!el.current)return;
  let alive=true;let cleanup=()=>{};
  (async()=>{
   const L=await import("leaflet");if(!alive||!el.current)return;
   if(instance.current){instance.current.remove();instance.current=null;}
   const map=L.map(el.current,{scrollWheelZoom:false}).setView(point||[18.5204,73.8567],picker?13:12);
   instance.current=map;
   L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19}).addTo(map);
   if(picker){const marker=L.circleMarker(point||[18.5204,73.8567],{radius:9,color:"#0f8b68",fillOpacity:.8}).addTo(map);map.on("click",(e:L.LeafletMouseEvent)=>{marker.setLatLng(e.latlng);onPick?.(e.latlng.lat,e.latlng.lng);});}
   else if(heat){
    const mod=await import("leaflet.heat");void mod;
    if(!alive)return;
    (L as any).heatLayer(issues.map(i=>[i.latitude,i.longitude,Math.max(.2,i.severity/5)]),{radius:26,blur:20,maxZoom:17}).addTo(map);
   }else{
    for(const i of issues){const circle=L.circleMarker([i.latitude,i.longitude],{radius:9,color:"#fff",weight:2,fillColor:color(i.status),fillOpacity:.95}).addTo(map);
     const safeTitle=document.createElement("strong");safeTitle.textContent=i.title;
     const pop=document.createElement("div");pop.append(safeTitle,document.createElement("br"));const code=document.createElement("small");code.textContent=i.code+" · "+i.status.replaceAll("_"," ");pop.append(code);const btn=document.createElement("button");btn.textContent="View details";btn.style.cssText="display:block;margin-top:8px;color:#0f8b68;font-weight:700";btn.onclick=()=>select?.(i.id);pop.append(btn);circle.bindPopup(pop);
    }
   }
   cleanup=()=>{map.remove();instance.current=null;};
  })();
  return()=>{alive=false;cleanup();};
 },[heat,issues,picker,point?.[0],point?.[1]]);
 return <div ref={el} role="application" aria-label="Interactive Pune civic issue map" style={{height,width:"100%",borderRadius:16,overflow:"hidden"}}/>;
}
