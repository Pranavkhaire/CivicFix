import "./globals.css";import "leaflet/dist/leaflet.css";
import type {Metadata} from "next";
export const metadata:Metadata={title:"CivicFix | Better Cities Begin With You",description:"Report, track, and resolve civic issues through transparent community action."};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}