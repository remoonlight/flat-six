import { useEffect, useState, type ComponentType } from "react";
import {
  DEFAULT_VEHICLE_PROFILE_ID,
  resolveVehicleProfile,
  type VehicleProfile,
} from "@porsche981/domain";
import { GaragePage } from "./pages/GaragePage";
import { LocatorPage } from "./pages/LocatorPage";
import { PartsBrowserPage } from "./pages/PartsBrowserPage";
import { VehicleSettingsPage } from "./pages/VehicleSettingsPage";
import type { BridgeStatus, Vehicle } from "./api";
import type { LocatorFocus } from "./locator-focus";
import porscheWordmark from "./assets/porsche-wordmark.svg";
import porsche981Mark from "./assets/porsche-981.svg";

function deferredPage<P extends object>(load: () => Promise<ComponentType<P>>) {
  let pending: Promise<ComponentType<P>> | undefined;
  return function DeferredPage(props: P) {
    const [Page, setPage] = useState<ComponentType<P> | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
      let current = true;
      pending ??= load().catch((failure: unknown) => { pending = undefined; throw failure; });
      pending.then(
        page => { if (current) setPage(() => page); },
        failure => { if (current) setError(String(failure)); },
      );
      return () => { current = false; };
    }, [attempt]);
    if (Page) return <Page {...props} />;
    return <section className="panel" role={error === null ? "status" : "alert"}>
      {error === null ? "正在加载页面…" : <><p>页面加载失败：{error}</p><button type="button" onClick={() => {
        setError(null); setAttempt(value => value + 1);
      }}>重试加载</button></>}
    </section>;
  };
}

const ObdPage = deferredPage(() => import("./pages/ObdPage").then(module => module.ObdPage));
const XrayTunePage = deferredPage(() => import("./pages/XrayTunePage").then(module => module.XrayTunePage));

type Tab =
  | "parts"
  | "maintenance"
  | "obd"
  | "settings"
  | "locator";

const TABS: { id: Tab; label: string }[] = [
  { id: "parts", label: "车库 · 零件浏览器" },
  { id: "maintenance", label: "零件维护状态" },
  { id: "obd", label: "实时 OBD" },
  { id: "settings", label: "车辆设置" },
  { id: "locator", label: "部件定位" },
];

function bridgeBannerText(s: BridgeStatus): string | null {
  if (s.state === "restarting" || s.state === "starting") {
    return `数据库桥接正在恢复…${s.detail ? `（${s.detail}）` : ""}`;
  }
  if (s.state === "down") {
    return `数据库桥接失败，请重启应用。${s.detail ? ` ${s.detail}` : ""}`;
  }
  return null;
}

function isXrayTuneHash(hash = window.location.hash): boolean {
  return hash.replace(/^#/, "").split("?")[0] === "xray-tune";
}

export function App() {
  const [xrayTuneOnly] = useState(() => isXrayTuneHash());
  const [tab, setTab] = useState<Tab>("parts");
  const [obdVisited, setObdVisited] = useState(false);
  const [codingDirty, setCodingDirty] = useState(false);
  const [codingDiscardVersion, setCodingDiscardVersion] = useState(0);
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const [locatorFocus, setLocatorFocus] = useState<LocatorFocus | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [vehicleProfile, setVehicleProfile] = useState<VehicleProfile>(() =>
    resolveVehicleProfile(DEFAULT_VEHICLE_PROFILE_ID),
  );

  useEffect(() => {
    void window.porsche981?.setCodingDraftDirty?.(codingDirty);
  }, [codingDirty]);

  useEffect(() => {
    let cancelled = false;
    window.porsche981?.getVehicle?.()
      .then((v) => {
        if (!cancelled && v) setVehicleProfile(resolveVehicleProfile(v));
      })
      .catch(() => {});
    const onVehicleUpdated = (event: Event) => {
      const detail = (event as CustomEvent<Vehicle | undefined>).detail;
      if (detail) setVehicleProfile(resolveVehicleProfile(detail));
    };
    window.addEventListener("porsche-vehicle-updated", onVehicleUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener("porsche-vehicle-updated", onVehicleUpdated);
    };
  }, []);

  useEffect(() => {
    const api = window.porsche981;
    if (!api?.getBridgeStatus) return;
    let cancelled = false;
    api.getBridgeStatus().then((s) => {
      if (!cancelled) setBridgeStatus(s);
    });
    const unsub = api.onBridgeStatus?.((s) => setBridgeStatus(s));
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  function goToTab(id: Tab) {
    if (tab === "obd" && id !== "obd" && codingDirty) { setPendingTab(id); return; }
    if (id === "obd") setObdVisited(true);
    if (id !== "locator") setLocatorFocus(null);
    setTab(id);
  }

  function openLocator(focus: LocatorFocus) {
    setLocatorFocus(focus);
    setTab("locator");
  }

  if (xrayTuneOnly) {
    return <XrayTunePage />;
  }

  const banner = bridgeStatus ? bridgeBannerText(bridgeStatus) : null;

  return (
    <div className="app-shell">
      <nav className="side">
        <div className="brand" aria-label={`Porsche ${vehicleProfile.shortBadge}`}>
          <img
            className="brand-wordmark"
            src={porscheWordmark}
            alt="PORSCHE"
            width={180}
            height={12}
            decoding="async"
          />
          {vehicleProfile.id === "981-boxster-s" ? (
            <img
              className="brand-model"
              src={porsche981Mark}
              alt=""
              width={32}
              height={13}
              decoding="async"
              aria-hidden="true"
            />
          ) : (
            <span className="brand-model-badge" data-testid="brand-model-badge">
              {vehicleProfile.shortBadge}
            </span>
          )}
        </div>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-tab={t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => goToTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <main className="content">
        {pendingTab && <section className="panel" role="alert" data-testid="coding-app-leave-review"><p>尚有未写入的调整，离开设码页会丢弃这些调整。</p>
          <button type="button" onClick={() => setPendingTab(null)}>继续修改</button>
          <button type="button" onClick={() => {
            setCodingDirty(false); setCodingDiscardVersion(v => v + 1);
            setTab(pendingTab); if (pendingTab !== "locator") setLocatorFocus(null); setPendingTab(null);
          }}>丢弃后离开</button>
        </section>}
        {banner && (
          <div
            className={
              bridgeStatus?.state === "down"
                ? "bridge-banner down"
                : "bridge-banner"
            }
            role="status"
          >
            {banner}
          </div>
        )}
        {tab !== "locator" && <PartsBrowserPage active={tab === "parts"} />}
        {tab === "maintenance" && <GaragePage />}
        <div hidden={tab !== "obd"}>
          {obdVisited && <ObdPage active={tab === "obd"} onCodingDraftChange={setCodingDirty} codingDiscardVersion={codingDiscardVersion} />}
        </div>
        {tab === "settings" && <VehicleSettingsPage />}
        {tab === "locator" && (
          <LocatorPage
            initialZoneId={locatorFocus?.zoneId}
            initialHotspotId={locatorFocus?.hotspotId}
            initialSku={locatorFocus?.sku}
          />
        )}
      </main>
    </div>
  );
}
