{
  "type": "AdaptiveCard",
  "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
  "version": "1.4",
  "body": [
    {
      "type": "ColumnSet",
      "columns": [
        {
          "type": "Column",
          "width": "stretch",
          "verticalContentAlignment": "center",
          "items": [
            { "type": "TextBlock", "text": "Price", "weight": "bolder", "wrap": true }
          ]
        },
        {
          "type": "Column",
          "width": "auto",
          "items": [
            {
              "type": "ActionSet",
              "actions": [
                {
                  "type": "Action.ToggleVisibility",
                  "title": "Single",
                  "targetElements": [
                    { "elementId": "singleSection", "isVisible": true },
                    { "elementId": "rangeSection", "isVisible": false }
                  ]
                },
                {
                  "type": "Action.ToggleVisibility",
                  "title": "Range",
                  "targetElements": [
                    { "elementId": "singleSection", "isVisible": false },
                    { "elementId": "rangeSection", "isVisible": true }
                  ]
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "id": "singleSection",
      "isVisible": false,
      "items": [
        {
          "type": "ColumnSet",
          "columns": [
            {
              "type": "Column",
              "width": 1,
              "items": [
                {
                  "type": "Input.ChoiceSet",
                  "id": "singleOperator",
                  "placeholder": "Operator",
                  "style": "compact",
                  "choices": [
                    { "title": "Equals", "value": "eq" },
                    { "title": "Not Equals", "value": "neq" },
                    { "title": "IN", "value": "in" },
                    { "title": "NOT IN", "value": "not_in" },
                    { "title": "Less Than", "value": "lt" },
                    { "title": "Greater Than", "value": "gt" },
                    { "title": "Less Than or Equal", "value": "lte" },
                    { "title": "Greater Than or Equal", "value": "gte" }
                  ]
                }
              ]
            },
            {
              "type": "Column",
              "width": 1,
              "items": [
                { "type": "Input.Text", "id": "singleValue", "placeholder": "Value" }
              ]
            }
          ]
        },
        {
          "type": "ActionSet",
          "actions": [
            { "type": "Action.Submit", "title": "Submit", "data": { "mode": "single" } }
          ]
        }
      ]
    },
    {
      "type": "Container",
      "id": "rangeSection",
      "isVisible": false,
      "items": [
        {
          "type": "ColumnSet",
          "columns": [
            {
              "type": "Column",
              "width": 2,
              "items": [
                {
                  "type": "Input.ChoiceSet",
                  "id": "rangeOperator",
                  "placeholder": "Operator",
                  "style": "compact",
                  "choices": [
                    { "title": "BETWEEN", "value": "between" },
                    { "title": "NOT BETWEEN", "value": "not_between" }
                  ]
                }
              ]
            },
            {
              "type": "Column",
              "width": 1,
              "items": [
                { "type": "Input.Text", "id": "fromValue", "placeholder": "From" }
              ]
            },
            {
              "type": "Column",
              "width": 1,
              "items": [
                { "type": "Input.Text", "id": "toValue", "placeholder": "To" }
              ]
            }
          ]
        },
        {
          "type": "ActionSet",
          "actions": [
            { "type": "Action.Submit", "title": "Submit", "data": { "mode": "range" } }
          ]
        }
      ]
    }
  ]
}
