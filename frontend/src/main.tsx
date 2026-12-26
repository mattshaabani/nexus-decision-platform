import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";

import { Access } from "./access";
import { initialSession } from "./identity";
import SignIn from "./SignIn";

const root = createRoot(document.getElementById("root")!);
root.render(
  <main className="journey" role="status">
    در حال بررسی دسترسی…
  </main>,
);
void initialSession.then((session) => {
  root.render(
    <StrictMode>
      {session && session !== "error" ? (
        <Access.Provider value={session}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </Access.Provider>
      ) : (
        <SignIn failed={session === "error"} />
      )}
    </StrictMode>,
  );
});
