import { createDrizzleClient } from "../adapters/persistence/drizzle/client.js";
import { DrizzleStoryRepository } from "../adapters/persistence/drizzle/story-repository.js";
import {
  formatConversionRunSummary,
  runLiveSetApplyConversion,
} from "./convert-live-set-apply-logic.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required for convert:live-set-apply");
  process.exit(1);
}

const dryRun = process.argv.includes("--dry-run");
const db = createDrizzleClient(databaseUrl);
const storyRepository = new DrizzleStoryRepository(db);

const stories = await storyRepository.listAll();

const summary = await runLiveSetApplyConversion({
  stories,
  storyRepository,
  dryRun,
});

console.log(formatConversionRunSummary(summary));