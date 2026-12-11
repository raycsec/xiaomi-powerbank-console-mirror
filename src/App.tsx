import React, { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import BrowserGate from "./components/BrowserGate.js";
import DevicePanel from "./components/DevicePanel.js";
import MirrorBanner from "./components/MirrorBanner.js";
import PageHeaderCard from "./components/PageHeaderCard.js";
import { getVisibleModels } from "./config/models.js";
import { I18nProvider, useI18n } from "./context/I18nContext.js";

const ModelsPage = lazy(() => import("./components/ModelsPage.js"));
const SupportQi2Page = lazy(() => import("./components/SupportQi2Page.js"));
const ExceptionGuidePage = lazy(() => import("./components/ExceptionGuidePage.js"));
const Wpb0525sTestPage = lazy(() => import("./components/Wpb0525sTestPage.js"));

function ShellRoutes() {
  const { t } = useI18n();
  const visibleModelCount = getVisibleModels().length;
  const homeElement = (
    <BrowserGate>
      <MirrorBanner />
      <div className="mirror-app">
        <PageHeaderCard title={t("app_title")} subtitle={t("app_subtitle")} />
        <div style={{ marginTop: 16 }}>
          <DevicePanel />
        </div>
      </div>
    </BrowserGate>
  );
  const testSiteElement = (
    <BrowserGate>
      <MirrorBanner />
      <div className="mirror-app">
        <Suspense fallback={null}>
          <Wpb0525sTestPage />
        </Suspense>
      </div>
    </BrowserGate>
  );

  return (
    <Routes>
      <Route path="/" element={homeElement} />
      <Route
        path="/models"
        element={
          <BrowserGate>
            <MirrorBanner />
            <div className="mirror-app">
              <PageHeaderCard
                title={t("models_title")}
                subtitle={t("models_subtitle", { count: visibleModelCount })}
                backTo="/"
              />
              <div style={{ marginTop: 16 }}>
                <Suspense fallback={null}>
                  <ModelsPage />
                </Suspense>
              </div>
            </div>
          </BrowserGate>
        }
      />
      <Route
        path="/supportqi2"
        element={
          <BrowserGate>
            <MirrorBanner />
            <div className="mirror-app">
              <Suspense fallback={null}>
                <SupportQi2Page />
              </Suspense>
            </div>
          </BrowserGate>
        }
      />
      <Route path="/0525s-test" element={testSiteElement} />
      <Route path="/0525s-test/" element={testSiteElement} />
      <Route
        path="/exception-guide"
        element={
          <BrowserGate>
            <MirrorBanner />
            <div className="mirror-app">
              <Suspense fallback={null}>
                <ExceptionGuidePage />
              </Suspense>
            </div>
          </BrowserGate>
        }
      />
      <Route path="*" element={homeElement} />
    </Routes>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <ShellRoutes />
      </BrowserRouter>
    </I18nProvider>
  );
}
