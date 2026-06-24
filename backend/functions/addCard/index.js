// POST /cards
// Body: { term, reading, meaning, level, type }
// Adds a card to the shared bank (PK=CARD#<id>). This function can only
// PutItem - it has no permission to read or modify any user's progress.

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require("crypto");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  try {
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
