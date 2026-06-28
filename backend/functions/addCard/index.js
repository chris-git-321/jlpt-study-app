// POST /cards
// Body: { term, reading, meaning, level, type }
// Adds a card to the shared bank (PK=CARD#<id>) AND immediately enrolls it
// in the requesting user's review queue (PK=USER#<id>, SK=PROGRESS#<id>),
// so a card added through the app shows up to study right away. Both
// writes are PutItem on the same table, so this needs no new permissions
// beyond what this function already had.

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require("crypto");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.jwt.claims.sub;
    const body = JSON.parse(event.body || "{}");
    const { term, reading, meaning, level, type } = body;

    if (!term || !meaning || !level || !type) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          error: "term, meaning, level, and type are required",
        }),
      };
    }

    const cardId = randomUUID();
    const today = new Date().toISOString().split("T")[0];

    await docClient.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          PK: `CARD#${cardId}`,
          SK: "META",
          cardId,
          term,
          reading: reading || "",
          meaning,
          level, // e.g. "N3", "N2"
          type, // "vocab" | "kanji"
        },
      })
    );

    await docClient.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          PK: `USER#${userId}`,
          SK: `PROGRESS#${cardId}`,
          box: 1,
          nextReviewDate: today,
        },
      })
    );

    return {
      statusCode: 201,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId }),
    };
  } catch (err) {
    console.error("addCard failed:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Could not add card" }),
    };
  }
};
