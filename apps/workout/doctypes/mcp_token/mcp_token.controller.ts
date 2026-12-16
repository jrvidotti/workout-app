import { defineController } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("MCP Token", { beforeInsert: mirrorUser, validate: mirrorUser } as any);
