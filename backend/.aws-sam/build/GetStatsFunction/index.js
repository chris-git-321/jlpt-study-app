// GET /stats
// Returns how many of the signed-in user's cards sit in each Leitner box,
// plus a total. Read-only - this function can only Query.

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, QueryCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.jwt.claims.sub;

    const result = await docClient.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
        ExpressionAttributeValues: {
          ":pk": `USER#${userId}`,
          ":prefix": "PROGRESS#",
        },
      })
    );

    const items = result.Items || [];
    const byBox = {};
    for (const item of items) {
      byBox[item.box] = (byBox[item.box] || 0) + 1;
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ totalCards: items.length, byBox }),
    };
  } catch (err) {
    console.error("getStats failed:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Could not fetch stats" }),
    };
  }
};
