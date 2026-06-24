// POST /cards/answer
// Body: { cardId, currentBox, correct }
// Moves the card up a Leitner box on a correct answer (further out next
// review), or back to box 1 on a wrong answer. This function can only
// UpdateItem - it has no permission to read or write the shared card bank.

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, UpdateCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

// Days until next review, indexed by Leitner box (1-5)
const BOX_INTERVALS_DAYS = [1, 3, 7, 14, 30];

exports.handler = async (event) => {
  try {
    const userId = event.requestContext.authorizer.jwt.claims.sub;
    const body = JSON.parse(event.body || "{}");
    const { cardId, correct } = body;
    const currentBox = Number(body.currentBox) || 1;

    if (!cardId || typeof correct !== "boolean") {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "cardId and correct (boolean) are required" }),
      };
    }

    const newBox = correct
      ? Math.min(currentBox + 1, BOX_INTERVALS_DAYS.length)
      : 1;

    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + BOX_INTERVALS_DAYS[newBox - 1]);
    const nextReviewDate = nextReview.toISOString().split("T")[0];

    await docClient.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: {
          PK: `USER#${userId}`,
          SK: `PROGRESS#${cardId}`,
        },
        UpdateExpression:
          "SET box = :box, nextReviewDate = :next, lastResult = :result",
        ExpressionAttributeValues: {
          ":box": newBox,
          ":next": nextReviewDate,
          ":result": correct ? "correct" : "incorrect",
        },
      })
    );

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ box: newBox, nextReviewDate }),
    };
  } catch (err) {
    console.error("submitAnswer failed:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Could not update progress" }),
    };
  }
};
