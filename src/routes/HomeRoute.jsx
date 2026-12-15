import { useState } from "react"
import Nav from "../components/Nav"
import Footer from "../components/Footer"
import { Outlet } from "react-router-dom"

export default function HomeRoute(){
    const [isTamil, setIsTamil] = useState(false);

    return(
        <div>
            <Nav isTamil={isTamil} setIsTamil={setIsTamil} />

            <Outlet context={{ isTamil, setIsTamil }} />
            <Footer></Footer>
        </div>
    )
}