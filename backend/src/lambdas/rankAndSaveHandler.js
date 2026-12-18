// Lambda #3: Selects winning strategy, computes Late-RSVP diff, and saves version to DynamoDB

import { selectBestCandidate, computePlanDiff } from "../solver/diffEngine.js";

let docClient = null;
let ddbCommands = null;

async function getDynamoTools() {
  if (!docClient) {
    const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient, PutCommand, QueryCommand } = await import("@aws-sdk/lib-dynamodb");
    docClient = DynamoDBDocumentClient.from(new DynamoDBClient({}));
    ddbCommands = { PutCommand, QueryCommand };
  }
  return { docClient, ...ddbCommands };
}

async function getNextVersion(tableName, weddingId) {
  const { docClient, QueryCommand } = await getDynamoTools();
  const res = await docClient.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "weddingId = :wid",
      ExpressionAttributeValues: { ":wid": weddingId },
      ScanIndexForward: false,
      Limit: 1,
    })
  );
  return (res.Items?.[0]?.version || 0) + 1;
}

export async function handler(event) {
  const {
    weddingId = "winter-shaadi-2026",
    tables = [],
    groups = [],
    previousAssignments = null,
    candidates = [],
  } = event;

  const { winner, comparison } = selectBestCandidate(candidates);
  const diff = computePlanDiff(tables, groups, previousAssignments, winner.assignments);
  const createdAt = new Date().toISOString();
  const tableName = process.env.PLANS_TABLE_NAME;

  let version = 1;
  let savedToDynamoDB = false;

  if (tableName) {
    version = await getNextVersion(tableName, weddingId);
    const versionKey = `V#${String(version).padStart(4, "0")}`;
    const { docClient, PutCommand } = await getDynamoTools();

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          weddingId,
          versionKey,
          version,
          createdAt,
          strategyUsed: winner.strategyUsed,
          tables,
          groups,
          assignments: winner.assignments,
          evaluation: winner.evaluation,
          comparison,
          diff,
        },
      })
    );
    savedToDynamoDB = true;
  }

  return {
    feasible: true,
    weddingId,
    version,
    versionKey: `V#${String(version).padStart(4, "0")}`,
    createdAt,
    savedToDynamoDB,
    strategyUsed: winner.strategyUsed,
    solveTimeMs: winner.solveTimeMs,
    assignments: winner.assignments,
    evaluation: winner.evaluation,
    comparison,
    diff,
  };
}