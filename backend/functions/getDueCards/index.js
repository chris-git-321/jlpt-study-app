// GET /cards/due
// Returns the signed-in user's cards whose nextReviewDate has arrived,
// using the DueCardsIndex GSI so this is a single Query, not a Scan.

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, QueryCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.jwt.claims.sub;
    const today = new Date().toISOString().split("T")[0];

    const result = await docClient.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        IndexName: "DueCardsIndex",
        KeyConditionExpression: "PK = :pk AND nextReviewDate <= :today",
        ExpressionAttributeValues: {
          ":pk": `USER#${userId}`,
          ":today": today,
        },
      })
    );

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result.Items || []),
    };
  } catch (err) {
    console.error("getDueCards failed:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Could not fetch due cards" }),
    };
  }
};
