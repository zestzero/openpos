package sales

import (
	"bytes"
	"context"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"

	"github.com/jackc/pgx/v5"

	"github.com/zestzero/openpos/db/sqlc"
)

const maxTransferSlipBytes = 3 * 1024 * 1024

var (
	ErrInvalidTransferSlip = errors.New("invalid transfer slip")
	ErrSlipAccessDenied    = errors.New("transfer slip access denied")
)

type TransferSlip struct {
	ContentType string `json:"content_type"`
	Photo       []byte `json:"photo"`
}

func transferSlipContentType(photo []byte, method string) (string, error) {
	if photo == nil {
		return "", nil
	}
	if method != "promptpay" || len(photo) == 0 || len(photo) > maxTransferSlipBytes {
		return "", ErrInvalidTransferSlip
	}

	cfg, format, err := image.DecodeConfig(bytes.NewReader(photo))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 32_000_000 {
		return "", ErrInvalidTransferSlip
	}
	switch format {
	case "jpeg", "png":
		return "image/" + format, nil
	default:
		return "", ErrInvalidTransferSlip
	}
}

func (s *Service) GetTransferSlip(ctx context.Context, reference, userID, role string) (*TransferSlip, error) {
	if userID == "" || (role != "owner" && role != "cashier") {
		return nil, ErrSlipAccessDenied
	}
	id, err := parseUUID(reference)
	if err != nil {
		return nil, ErrOrderNotFound
	}
	order, err := s.queries.GetOrderByID(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		order, err = s.queries.GetOrderByClientUUID(ctx, reference)
	}
	if err != nil {
		return nil, err
	}
	if role != "owner" && order.UserID.String() != userID {
		return nil, ErrSlipAccessDenied
	}
	payment, err := s.queries.GetPaymentByOrderID(ctx, order.ID)
	if err != nil {
		return nil, err
	}
	if len(payment.SlipPhoto) == 0 || !payment.SlipContentType.Valid {
		return nil, ErrOrderNotFound
	}
	return &TransferSlip{ContentType: payment.SlipContentType.String, Photo: payment.SlipPhoto}, nil
}

func checkExistingSlip(payment sqlc.Payment, requested []byte) error {
	if requested != nil && len(payment.SlipPhoto) == 0 {
		return ErrInvalidTransferSlip
	}
	return nil
}
