import React from "react";
import { Link, useLocation } from "react-router-dom";
import { UI_BADGE_VERSION } from "../config/version.js";
import { useI18n } from "../context/I18nContext.js";

const REPO_URL = "https://github.com/raycsec/xiaomi-powerbank-console-mirror";
const UPSTREAM_URL = "https://powerbank.mieco.net/";

export default function MirrorBanner() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const isSupportQi2 = pathname === "/supportqi2";

  return (
    <div className="mirror-banner">
      <div className="mirror-banner__inner">
        <div className="mirror-banner__text">
          <div className="mirror-banner__line1">
            <span>此网站为基于原始hid协议开发的版本</span>
            <span className="mirror-banner__ver-badge"><span className="cap-trim">{UI_BADGE_VERSION}</span></span>
            <span>
              | 原网址：{" "}
              <a href={UPSTREAM_URL} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
                {UPSTREAM_URL}
              </a>{" "}
              · 此重构版本支持部分设备 MPP 25W 开启和关闭配置
            </span>
          </div>
          <div className="mirror-banner__line2">
            仅供学习研究，不推荐非官方修改设备行为，相关安全与法律风险请自行承担 · 开源地址：{" "}
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" style={{ color: "#ffffff", textDecoration: "underline" }}>
              github.com/raycsec/xiaomi-powerbank-console-mirror
            </a>
          </div>
        </div>
        <Link to={isSupportQi2 ? "/" : "/supportqi2"} className="mirror-banner__btn">
          {isSupportQi2 ? "← 返回应用" : t("nav_support_qi2")}
        </Link>
      </div>
    </div>
  );
}
