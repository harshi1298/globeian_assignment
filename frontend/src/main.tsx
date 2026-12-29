import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Files } from "lucide-react";
import { client } from "./api";
import { Staff } from "./staff";
import { Track } from "./track";
import "./style.css";
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <header>
        <nav>
          <Link className="brand" to="/">
            <Files />
            PaperTrail
          </Link>
          <Link to="/track">Track an order</Link>
          <Link to="/login">Staff portal</Link>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/track" element={<Track />} />
          <Route path="*" element={<Staff />} />
        </Routes>
      </main>
    </BrowserRouter>
  </QueryClientProvider>,
);
