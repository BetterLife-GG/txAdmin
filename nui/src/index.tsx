import React from "react";
import { createRoot } from "react-dom/client";
import MenuWrapper from "./MenuWrapper";
import "./index.css";
import { ThemeProvider, StyledEngineProvider, createTheme } from "@mui/material";
import { RecoilRoot } from "recoil";
import { MaterialDesignContent, SnackbarProvider } from "notistack";
import { registerDebugFunctions } from "./utils/registerDebugFunctions";
import { useNuiEvent } from "./hooks/useNuiEvent";
import styled from "@emotion/styled";
import rawMenuTheme from "./styles/theme";
import rawMenuRedmTheme from "./styles/theme-redm";
import { useIsRedm } from "./state/isRedm.state";

registerDebugFunctions();

declare module "@mui/material/styles" {
  interface Theme {
    name: string;
    logo: string;
  }

  interface ThemeOptions {
    name?: string;
    logo?: string;
  }
}

const menuRedmTheme = createTheme(rawMenuRedmTheme);
const menuTheme = createTheme(rawMenuTheme);

const StyledMaterialDesignContent = styled(MaterialDesignContent)(() => ({
  "&.notistack-MuiContent-default": {
    color: "#F4F6FA",
    backgroundColor: "#1B1E24",
  },
  "&.notistack-MuiContent-info": {
    backgroundColor: "#2A8CFF",
    color: "#FFFFFF",
  },
  "&.notistack-MuiContent-success": {
    backgroundColor: "#16A34A",
    color: "#FFFFFF",
  },
  "&.notistack-MuiContent-warning": {
    backgroundColor: "#F59E0B",
    color: "#111827",
  },
  "&.notistack-MuiContent-error": {
    backgroundColor: "#EF4444",
    color: "#FFFFFF",
  },
}));

const App = () => {
  const [isRedm, setIsRedm] = useIsRedm();

  useNuiEvent<string>("setGameName", (gameName: string) => {
    setIsRedm(gameName === "redm");
  });

  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={isRedm ? menuRedmTheme : menuTheme}>
        <SnackbarProvider
          maxSnack={5}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          disableWindowBlurListener={true}
          Components={{
            default: StyledMaterialDesignContent,
            info: StyledMaterialDesignContent,
            success: StyledMaterialDesignContent,
            warning: StyledMaterialDesignContent,
            error: StyledMaterialDesignContent,
          }}
        >
          <React.Suspense fallback={<></>}>
            <MenuWrapper />
          </React.Suspense>
        </SnackbarProvider>
      </ThemeProvider>
    </StyledEngineProvider>
  );
};

const rootContainer = document.getElementById("root")!;
const root = createRoot(rootContainer);
root.render(
  <RecoilRoot>
    <App />
  </RecoilRoot>
);
