// Lambda #4: API Gateway HTTP handler for demo data, Step Functions solve, and DynamoDB plan history

import { createDemoWedding, LATE_RSVP_DEMO_GROUP } from "../data/demoWedding.js";

const CORS_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
};

function jsonResponse(statusCode, data) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(data),
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let sfnTools = null;
let ddbTools = null;

async function getSfnTools() {
  if (!sfnTools) {
    const { SFNClient, StartExecutionCommand, DescribeExecutionCommand } = await import("@aws-sdk/client-sfn");
    sfnTools = {
      sfnClient: new SFNClient({}),
      StartExecutionCommand,
      DescribeExecutionCommand,
    };
  }
  return sfnTools;
}

async function getDynamoTools() {
  if (!ddbTools) {
    const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient, QueryCommand, DeleteCommand } = await import("@aws-sdk/lib-dynamodb");
    ddbTools = {
      docClient: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      QueryCommand,
      DeleteCommand,
    };
  }
  return ddbTools;
}

function getNormalizedPath(event) {
  const stage = event.requestContext?.stage;
  let path = event.rawPath || event.path || "/";
  if (stage && stage !== "$default" && path.startsWith(`/${stage}`)) {
    path = path.slice(stage.length + 1) || "/";
  }
  return path;
}

export async function handler(event) {
  const method = event.requestContext?.http?.method || event.httpMethod || "GET";
  const path = getNormalizedPath(event);

  if (method === "OPTIONS") {
    return jsonResponse(200, { ok: true });
  }

  try {
    if (method === "GET" && path === "/demo") {
      return jsonResponse(200, {
        wedding: createDemoWedding(),
        lateRsvpSample: LATE_RSVP_DEMO_GROUP,
      });
    }

    if (method === "POST" && path === "/solve") {
      const stateMachineArn = process.env.STATE_MACHINE_ARN;
      if (!stateMachineArn) {
        return jsonResponse(500, { error: "STATE_MACHINE_ARN environment variable is not configured." });
      }

      const payload = typeof event.body === "string" ? JSON.parse(event.body) : event.body || {};
      const { sfnClient, StartExecutionCommand, DescribeExecutionCommand } = await getSfnTools();

      const startRes = await sfnClient.send(
        new StartExecutionCommand({
          stateMachineArn,
          input: JSON.stringify(payload),
        })
      );

      // Poll Standard Workflow until completion (enables visual execution graph in AWS Console)
      const deadline = Date.now() + 25000;
      while (Date.now() < deadline) {
        await sleep(300);
        const desc = await sfnClient.send(
          new DescribeExecutionCommand({ executionArn: startRes.executionArn })
        );

        if (desc.status === "SUCCEEDED") {
          const result = JSON.parse(desc.output || "{}");
          return jsonResponse(result.feasible === false ? 422 : 200, {
            ...result,
            executionArn: startRes.executionArn,
          });
        }

        if (desc.status !== "RUNNING") {
          return jsonResponse(500, {
            error: `Step Functions execution ended with status: ${desc.status}`,
            cause: desc.cause || null,
          });
        }
      }

      return jsonResponse(504, { error: "Solver timed out waiting for Step Functions." });
    }

    if (method === "GET" && path.startsWith("/plans/")) {
      const weddingId = decodeURIComponent(path.replace("/plans/", "").trim());
      const tableName = process.env.PLANS_TABLE_NAME;
      if (!tableName) {
        return jsonResponse(500, { error: "PLANS_TABLE_NAME environment variable is not configured." });
      }

      const { docClient, QueryCommand } = await getDynamoTools();
      const res = await docClient.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "weddingId = :wid",
          ExpressionAttributeValues: { ":wid": weddingId },
          ScanIndexForward: false,
        })
      );

      return jsonResponse(200, {
        weddingId,
        count: res.Items?.length || 0,
        plans: res.Items || [],
      });
    }

    if (method === "DELETE" && path.startsWith("/plans/")) {
      const weddingId = decodeURIComponent(path.replace("/plans/", "").trim());
      const tableName = process.env.PLANS_TABLE_NAME;
      const { docClient, QueryCommand, DeleteCommand } = await getDynamoTools();

      const existing = await docClient.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "weddingId = :wid",
          ExpressionAttributeValues: { ":wid": weddingId },
        })
      );

      for (const item of existing.Items || []) {
        await docClient.send(
          new DeleteCommand({
            TableName: tableName,
            Key: { weddingId: item.weddingId, versionKey: item.versionKey },
          })
        );
      }

      return jsonResponse(200, {
        weddingId,
        deletedCount: existing.Items?.length || 0,
      });
    }

    return jsonResponse(404, { error: `Route not found: ${method} ${path}` });
  } catch (err) {
    console.error("API Handler Error:", err);
    return jsonResponse(500, { error: err.message || "Internal server error" });
  }
}