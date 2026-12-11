import type { HidLogDirection, HidLogEntry } from "../types/domain.js";
import React from "react";

function resolveDirectionClass(direction: HidLogDirection): string {
  if (direction === "TX") return "proto-dir--tx";
  if (direction === "RX") return "proto-dir--rx";
  if (direction === "INFO") return "proto-dir--info";
  return "proto-dir--err";
}

export interface ProtocolLogListProps {
  logs: HidLogEntry[];
  emptyText: string;
  boxRef?: React.Ref<HTMLDivElement>;
}

export default function ProtocolLogList({ logs, emptyText, boxRef }: ProtocolLogListProps) {
  return (
    <div ref={boxRef} className="proto-log-box">
      {logs.length ? (
        logs.map((entry, idx) => (
          <div key={`${entry.at}-${idx}`} className="proto-log-row">
            <span className={`proto-dir ${resolveDirectionClass(entry.direction)}`}>
              <span className="cap-trim">{entry.direction}</span>
            </span>
            <span className="proto-label">{entry.label}</span>
            <span className="proto-hex mono">{entry.hex}</span>
          </div>
        ))
      ) : (
        <div className="card-subtitle">{emptyText}</div>
      )}
    </div>
  );
}
