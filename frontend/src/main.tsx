import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useMatch,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Files, Search, LayoutDashboard } from "lucide-react";
import { client } from "./api";
import { Staff } from "./staff";
import { Track } from "./track";
import "./style.css";
function Header() {
  const tracking = useMatch("/track");
  return (
    <header>
      <nav aria-label="Main">
        <Link className="brand" to="/">
          <Files aria-hidden />
          PaperTrail
        </Link>
        <NavLink to="/track">
          <Search size={16} />
          Track an order
        </NavLink>
        <Link to="/login" aria-current={tracking ? undefined : "location"}>
          <LayoutDashboard size={16} />
          Staff portal
        </Link>
      </nav>
    </header>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Header />
      <main>
        <Routes>
          <Route path="/track" element={<Track />} />
          <Route path="*" element={<Staff />} />
        </Routes>
      </main>
    </BrowserRouter>
  </QueryClientProvider>,
);
