# Multiplayer mobile table

The portrait table has dedicated layouts for two through ten players. Seats follow the server's clockwise order around the local player. A hand keeps the same occupied positions after a departure. The board has its own row and the local hand anchors the bottom. The felt and seat grid are sized by their content. The active player has a ring around their avatar. Tapping a seat reveals its full display name and exact stack. Short screens use smaller face-down markers. Revealed cards remain visible. The felt area can scroll independently if a crowded reveal exceeds the available height.

The fixed action dock identifies the acting player and shows seconds remaining. On your turn it shows legal actions. Bet and Raise open the amount sheet with the server deadline and allowed range. A new action revision discards the draft. Player details, previous results, and confirmed departure are available contextually. The mobile back button keeps the seat.

The multiplayer layout test uses a real browser seat plus independent authenticated Socket.IO clients. It checks geometry across five phone sizes, completes all four betting streets and checks credit conservation. The eight-player scenario reconnects a participant. Crowded scenarios include folds, and the ten-player scenario settles unequal all-ins. Portrait screenshots are captured at 390 px, with a separate 320 px shot on the local player's turn.

## Screenshots

[2 players](screenshots/multiplayer-mobile/2-players.png) · [4 players](screenshots/multiplayer-mobile/4-players.png) · [6 players](screenshots/multiplayer-mobile/6-players.png) · [7 players](screenshots/multiplayer-mobile/7-players.png) · [8 players](screenshots/multiplayer-mobile/8-players.png) · [9 players](screenshots/multiplayer-mobile/9-players.png) · [10 players](screenshots/multiplayer-mobile/10-players.png)

[10 players with the 320 px action dock](screenshots/multiplayer-mobile/10-players-320-actions.png) · [Desktop river regression](screenshots/multiplayer-mobile/1440-river.png)

[320 px raise sheet](screenshots/multiplayer-mobile/10-players-320-sizing.png) · [Ten-player showdown](screenshots/multiplayer-mobile/10-players-showdown.png) · [Reconnected eight-player table](screenshots/multiplayer-mobile/8-players-reconnected.png)
