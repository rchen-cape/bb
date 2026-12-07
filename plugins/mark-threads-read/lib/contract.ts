import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const markReadInputSchema = z
  .object({ threadIds: z.array(z.string().min(1)) })
  .strict();
export type MarkReadInput = z.infer<typeof markReadInputSchema>;

export const markReadResultSchema = z
  .object({
    markedThreadIds: z.array(z.string()),
    failed: z.array(
      z.object({ threadId: z.string(), message: z.string() }).strict(),
    ),
  })
  .strict();
export type MarkReadResult = z.infer<typeof markReadResultSchema>;

export const markReadRpc = defineRpcContract({
  markRead: {
    input: markReadInputSchema,
    output: markReadResultSchema,
  },
});
