import { verifyMigrationArtifacts } from "./migration-safety";

verifyMigrationArtifacts()
    .then(({ migrations }) => {
        console.log(`Verified ${migrations} committed migration(s).`);
    })
    .catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    });
