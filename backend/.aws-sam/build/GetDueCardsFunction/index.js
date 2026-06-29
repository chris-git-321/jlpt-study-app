// GET /cards/due
// Returns the signed-in user's cards whose nextReviewDate has arrived.
//
// Two steps, because progress and card content live as separate items:
//   1. Query the DueCardsIndex GSI for this user's due PROGRESS# records
//      (box, nextReviewDate - but not the word itself)
//   2. BatchGetItem the matching CARD# records to pull in term/reading/
//      meaning/level, then merge the two together for the frontend.

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  QueryCommand,
  BatchGetCommand,
} = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.jwt.claims.sub;
    const today = new Date().toISOString().split("T")[0];

    const progressResult = await docClient.send(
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

    const progressItems = progressResult.Items || [];
    if (progressItems.length === 0) {
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([]),
      };
    }

    // SK is "PROGRESS#<cardId>" - pull the id back out to look up the card.
    const keys = progressItems.map((p) => ({
      PK: `CARD#${p.SK.replace("PROGRESS#", "")}`,
      SK: "META",
    }));

    const batchResult = await docClient.send(
      new BatchGetCommand({
        RequestItems: { [TABLE_NAME]: { Keys: keys } },
      })
    );

    const cardsById = {};
    for (const card of batchResult.Responses?.[TABLE_NAME] || []) {
      cardsById[card.cardId] = card;
    }

    const merged = progressItems.map((p) => {
      const cardId = p.SK.replace("PROGRESS#", "");
      const card = cardsById[cardId] || {};
      return {
        cardId,
        box: p.box,
        nextReviewDate: p.nextReviewDate,
        term: card.term,
        reading: card.reading,
        meaning: card.meaning,
        level: card.level,
        type: card.type,
      };
    });

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(merged),
    };
  } catch (err) {
    console.error("getDueCards failed:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Could not fetch due cards" }),
    };
  }
};
