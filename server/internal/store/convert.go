// Package store holds the database queries as typed Go functions, generated
// by sqlc from the SQL in queries/ (D6 DB2, phase 7). Every file but this
// one is generated: change the SQL, then regenerate (see server/sqlc.yaml).
//
// This file turns Postgres's own value types into the ones the rules engine
// uses, exactly: a numeric becomes a shopspring decimal digit for digit
// (never through a float, D7), a date becomes a calendar.Date.
package store

import (
	"errors"
	"math/big"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/shopspring/decimal"

	"github.com/masterbobi2008-blip/rezero-db/server/internal/rules/calendar"
)

// Decimal turns a numeric into an exact decimal. A missing value (NULL) is
// zero with ok false; NaN and infinity are refused (the schema never stores
// them).
func Decimal(n pgtype.Numeric) (d decimal.Decimal, ok bool, err error) {
	if !n.Valid {
		return decimal.Zero, false, nil
	}
	if n.NaN || n.InfinityModifier != pgtype.Finite {
		return decimal.Zero, false, errors.New("a numeric value is not a finite number")
	}
	if n.Int == nil {
		return decimal.Zero, true, nil
	}
	return decimal.NewFromBigInt(n.Int, n.Exp), true, nil
}

// Numeric turns an exact decimal into a numeric for a query.
func Numeric(d decimal.Decimal) pgtype.Numeric {
	return pgtype.Numeric{Int: new(big.Int).Set(d.Coefficient()), Exp: d.Exponent(), Valid: true}
}

// Date turns a Postgres date into a calendar.Date; NULL is the zero Date.
func Date(d pgtype.Date) calendar.Date {
	if !d.Valid {
		return calendar.Date{}
	}
	return calendar.New(d.Time.Year(), d.Time.Month(), d.Time.Day())
}

// PgDate turns a calendar.Date into a Postgres date; the zero Date is NULL.
func PgDate(d calendar.Date) pgtype.Date {
	if d.IsZero() {
		return pgtype.Date{}
	}
	return pgtype.Date{Time: time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, time.UTC), Valid: true}
}

// TrashDays is how many days a deleted session waits in the Trash before it
// is gone for good (phase 28, D10). The Trash lists, restores and empties by
// this one number; the queries take it as an argument so it lives only here.
const TrashDays = 30
