using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Shared.Domain.ValueObjects;

public sealed record Money
{
    private const int MaxDecimalPlaces = 2;
    private const string DefaultCurrency = "USD";

    public decimal Amount { get; private set; }
    public string Currency { get; private set; }

    private Money(decimal amount, string currency)
    {
        Amount = amount;
        Currency = currency;
    }

    public static Result<Money> Create(decimal amount, string currency = DefaultCurrency)
    {
        if (amount < 0)
            return Error.Validation("Money.Amount.Negative",
                "Amount cannot be negative");

        if (string.IsNullOrWhiteSpace(currency))
            return Error.Validation("Money.Currency.Empty",
                "Currency code is required");

        if (currency.Length != 3)
            return Error.Validation("Price.Currency.InvalidLength",
                "Currency code must be 3 characters (ISO 4217)");

        return new Money(amount, currency.ToUpperInvariant());
    }

    public Money Add(Money other)
    {
        if (Currency != other.Currency)
            throw new InvalidOperationException(
                $"Cannot add prices with different currencies: {Currency} and {other.Currency}");

        return new Money(Amount + other.Amount, Currency);
    }

    public Money Subtract(Money other)
    {
        if (Currency != other.Currency)
            throw new InvalidOperationException(
                $"Cannot subtract prices with different currencies: {Currency} and {other.Currency}");

        var result = Amount - other.Amount;

        return result < 0
            ? new Money(0, Currency)
            : new Money(result, Currency);
    }

    public Money Multiply(decimal multiplier)
    {
        if (multiplier < 0)
            throw new ArgumentException("Multiplier cannot be negative", nameof(multiplier));

        return new Money(Math.Round(Amount * multiplier, 2), Currency);
    }

    public override string ToString() => $"{Amount:N2} {Currency}";
}
