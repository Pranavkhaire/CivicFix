"use client";
import {useEffect,useRef,useState} from "react";
import type {Issue} from "./api";
import {color} from "./api";

type Props={
 issues:Issue[];
 heat?:boolean;
 select?:(id:string)=>void;
 picker?:boolean;
 point?:[number,number];
 onPick?:(lat:number,lng:number)=>void;
 height?:number;
};

const DEFAULT_CENTER:[number,number]=[18.5204,73.8567];
const isValidPoint=(pt?:[number,number]):pt is [number,number]=>
 Boolean(pt&&Number.isFinite(pt[0])&&Number.isFinite(pt[1])&&Math.abs(pt[0])<=90&&Math.abs(pt[1])<=180);

export default function Map({issues,heat=false,select,picker=false,point,onPick,height=480}:Props){
 const el=useRef<HTMLDivElement>(null);
 const mapRef=useRef<any>(null);
 const leafletRef=useRef<any>(null);
 const layerRef=useRef<any>(null);
 const pickerMarkerRef=useRef<any>(null);
 const [ready,setReady]=useState(false);
 const selectRef=useRef(select);
 const onPickRef=useRef(onPick);

 selectRef.current=select;
 onPickRef.current=onPick;

 useEffect(()=>{
  if(!el.current)return;
  let alive=true;
  (async()=>{
   const L=await import("leaflet");
   if(!alive||!el.current)return;
   (window as any).L=L;
   leafletRef.current=L;
   if(mapRef.current){mapRef.current.remove();mapRef.current=null;}
   const initialCenter=isValidPoint(point)?point:DEFAULT_CENTER;
   const map=L.map(el.current,{scrollWheelZoom:false}).setView(initialCenter,picker?14:12);
   mapRef.current=map;
   L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom:19
   }).addTo(map);
   if(picker){
    const marker=L.circleMarker(initialCenter,{radius:10,color:"#293241",weight:2,fillColor:"#EE6C4D",fillOpacity:.9}).addTo(map);
    pickerMarkerRef.current=marker;
    map.on("click",(e:any)=>{
     marker.setLatLng(e.latlng);
     onPickRef.current?.(Number(e.latlng.lat.toFixed(6)),Number(e.latlng.lng.toFixed(6)));
    });
   }
   requestAnimationFrame(()=>{if(alive)map.invalidateSize();});
   setReady(true);
  })();
  return()=>{
   alive=false;
   setReady(false);
   pickerMarkerRef.current=null;
   layerRef.current=null;
   if(mapRef.current){mapRef.current.remove();mapRef.current=null;}
  };
 },[picker]);

 useEffect(()=>{
  const map=mapRef.current;
  const L=leafletRef.current;
  if(!map||!L)return;

  if(picker){
   if(isValidPoint(point)&&pickerMarkerRef.current){
    pickerMarkerRef.current.setLatLng(point);
    map.panTo(point,{animate:false});
   }
   return;
  }

  let alive=true;
  (async()=>{
   if(layerRef.current){map.removeLayer(layerRef.current);layerRef.current=null;}
   const valid=issues.filter(i=>Number.isFinite(i.latitude)&&Number.isFinite(i.longitude));

   if(heat){
    await import("leaflet.heat");
    if(!alive||!mapRef.current)return;
    const heatLayer=(L as any).heatLayer(
     valid.map(i=>[i.latitude,i.longitude,Math.max(.2,i.severity/5)]),
     {radius:26,blur:20,maxZoom:17}
    );
    heatLayer.addTo(map);
    layerRef.current=heatLayer;
   }else{
    const group=L.layerGroup();
    for(const i of valid){
     const circle=L.circleMarker([i.latitude,i.longitude],{
      radius:9,color:"#fff",weight:2,fillColor:color(i.status),fillOpacity:.95
     });
     const safeTitle=document.createElement("strong");
     safeTitle.textContent=i.title;
     const pop=document.createElement("div");
     pop.append(safeTitle,document.createElement("br"));
     const code=document.createElement("small");
     code.textContent=i.code+" · "+i.status.replaceAll("_"," ");
     pop.append(code);
     const btn=document.createElement("button");
     btn.textContent="View details";
     btn.style.cssText="display:block;margin-top:8px;color:#3D5A80;font-weight:700";
     btn.onclick=()=>selectRef.current?.(i.id);
     pop.append(btn);
     circle.bindPopup(pop);
     circle.addTo(group);
    }
    group.addTo(map);
    layerRef.current=group;
   }

   if(isValidPoint(point)){
    map.setView(point,15);
   }else if(valid.length===1){
    map.setView([valid[0].latitude,valid[0].longitude],15);
   }else if(valid.length>1){
    const bounds=L.latLngBounds(valid.map(i=>[i.latitude,i.longitude]));
    map.fitBounds(bounds,{padding:[32,32],maxZoom:15});
   }else{
    map.setView(DEFAULT_CENTER,12);
   }
  })();
  return()=>{alive=false;};
 },[ready,issues,heat,picker,point?.[0],point?.[1]]);

 return <div ref={el} role="application" aria-label="Interactive Pune civic issue map" style={{height,width:"100%",borderRadius:16,overflow:"hidden"}}/>;
}
