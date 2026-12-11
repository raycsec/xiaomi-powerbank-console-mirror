import type { HidClient } from "../../hid/HidClient.js";
import type { Qi2ProtocolId, Qi2SetResult, Qi2Status, Qi2StrategyError } from "../../types/domain.js";
import type { Qi2ExecuteOptions } from "../qi2Strategies.js";
import { createQi2StatusCommand } from "../commands.js";
import { Qi2ProtocolError } from "../errors.js";
import { QI2_STRATEGIES } from "../qi2Strategies.js";

export class Qi2Service {
  async getStatus(client: HidClient): Promise<Qi2Status> {
    return client.execute(createQi2StatusCommand());
  }

  async setEnabled(
    client: HidClient,
    targetEnabled: boolean,
    protocolChain: Qi2ProtocolId[] = ["encrypted", "legacy"],
    options: Qi2ExecuteOptions = {},
  ): Promise<Qi2SetResult> {
    if (!protocolChain.length) {
      throw new Qi2ProtocolError("none", "MPP 25W toggle is not supported for this model");
    }
    client.qi2InFlight = true;
    return client
      .enqueue(async () => {
        const errors: Qi2StrategyError[] = [];
        const causes: unknown[] = [];
        for (let i = 0; i < protocolChain.length; i += 1) {
          const strategyId = protocolChain[i];
          const strategy = QI2_STRATEGIES[strategyId];
          if (!strategy) continue;
          try {
            const result = await strategy.execute(client, targetEnabled, options);
            return {
              ...result,
              usedFallback: i > 0,
              errors,
            };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            errors.push({ protocol: strategyId, message });
            causes.push(err);
            client.emitLog("WARN", `MPP 25W ${strategyId} strategy failed`, null, { message });
            if (!client.opened) break;
          }
        }
        const summary = errors.map((e) => `${e.protocol}: ${e.message}`).join(" | ");
        const lastProto = errors[errors.length - 1]?.protocol ?? protocolChain[0];
        throw new Qi2ProtocolError(
          lastProto,
          summary || "All MPP 25W protocols failed",
          errors,
          causes,
        );
      })
      .finally(() => {
        client.qi2InFlight = false;
      });
  }
}
