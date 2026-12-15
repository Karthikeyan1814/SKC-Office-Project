import "../styles/Nav.css";
import { NavLink, Link, useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";
import { HiBars3, HiXMark } from "react-icons/hi2";
import { HiOutlineSwatch } from "react-icons/hi2";
import { HashLink } from "react-router-hash-link";
import { useUniversalTheme } from "../context/ThemeContext";
import { handleConsultationNavigation } from "../utils/bookingHelper";
import { getAuthRole } from "../utils/tokenHelper";

export default function Nav({ isTamil = false, setIsTamil }) {
    const navigate = useNavigate();
    const location = useLocation();
    const isHomePage = location.pathname === "/";
    const { setIsThemeModalOpen } = useUniversalTheme();
    const [open, setOpen] = useState(false);
    const [current ,setCurrent]=useState("admin");
    const role = getAuthRole();
    const isAdmin = role === "ADMIN";

    return (
        <nav className="nav-container">

            <section className="nav-main-section">
                <img  style={{}} src="/skc-sub-logo.svg" alt="Logo" />
                <h2>Sri Kathiravan & Co.,</h2>
            </section>

            {/* Mobile Burger */}
            <button
                className="menu-btn"
                onClick={() => setOpen(!open)}
            >
                {open ? <HiXMark /> : <HiBars3 />}
            </button>

        

             
            <ul className={`nav-section ${open ? "active" : ""}`}>

                <Link to="/" onClick={() => setOpen(false)}>
                    <li>Home</li>
                </Link>

                <HashLink smooth to="/#process">
                    <li>Process</li>
                </HashLink>

                <HashLink smooth to="/#service">
                    <li>Service</li>
                </HashLink>

                <HashLink smooth to="/#contact">
                    <li>Contacts</li>
                </HashLink>

                

                
                <NavLink to="actDetails"><li>Act File</li></NavLink>

                <li
                    style={{ cursor: "pointer", color: "goldenrod", fontWeight: "700" }}
                    onClick={() => {
                        setOpen(false);
                        handleConsultationNavigation(navigate);
                    }}
                >
                    Book Call
                </li>

                {/* {isAdmin && (
                    <li
                        style={{ cursor: "pointer", color: "var(--gold, #f59e0b)", fontWeight: "700" }}
                        onClick={() => {
                            setOpen(false);
                            setIsThemeModalOpen(true);
                        }}
                        className="mobile-btn"
                    >
                        🎨 Theme Colors (Admin)
                    </li>
                )} */}

                {isHomePage && setIsTamil && (
                    <div className="home-translator-wrap mobile-btn">
                        <button
                            type="button"
                            className={`home-translator-btn ${isTamil ? "active-tamil" : ""}`}
                            onClick={() => {
                                setIsTamil((prev) => !prev);
                                setOpen(false);
                            }}
                            title={isTamil ? "Click to switch to Default" : "Click to translate Home content into தமிழ்"}
                            id="home-tamil-translator-btn-mobile"
                        >
                            <span style={{ fontSize: "16px" }}>🌐</span>
                            <span>
                                {isTamil ? "தமிழ் (இயங்குகிறது) • Switch to Default" : "Translate Home to தமிழ் (Tamil)"}
                            </span>
                        </button>
                    </div>
                )}

                <NavLink to={"/SignIn"} onClick={() => setOpen(false)}>
                    <button className="yellow-btn mobile-btn">
                        Sign In
                    </button>
                </NavLink>

            </ul>

            <div className="nav-right-actions" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                {/* {isAdmin && (
                    <button
                        className="theme-nav-btn desktop-btn"
                        onClick={() => setIsThemeModalOpen(true)}
                        title="Universal Theme & Color Settings (Admin Only)"
                    >
                        <HiOutlineSwatch size={19} />
                    </button>
                )} */}

                {isHomePage && setIsTamil && (
                    <div className="home-translator-wrap desktop-btn">
                        <button
                            type="button"
                            className={`home-translator-btn ${isTamil ? "active-tamil" : ""}`}
                            onClick={() => setIsTamil((prev) => !prev)}
                            title={isTamil ? "Click to switch to Default" : "Click to translate Home content into தமிழ்"}
                            id="home-tamil-translator-btn"
                        >
                            <span style={{ fontSize: "16px" }}>🌐</span>
                            <span>
                                {isTamil ? "தமிழ் (இயங்குகிறது) • Switch to Default" : "Translate Home to தமிழ் (Tamil)"}
                            </span>
                        </button>
                    </div>
                )}

                <NavLink to={"/SignIn"}>
                    <button className="yellow-btn desktop-btn">
                        Sign In
                    </button>
                </NavLink>
            </div>

        </nav>
    );
}