using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Errors;

public static class AuditoriumErrors
{
    public static Error NotFound(Guid auditoriumId) =>
        Error.NotFound(
            "Auditorium.NotFound",
            $"Auditorium with ID '{auditoriumId}' was not found");

    public static Error SeatNotFound(Guid seatId) =>
        Error.NotFound(
            "Auditorium.SeatNotFound",
            $"Seat with ID '{seatId}' was not found in this ");

    public static Error DuplicateSeat(int row, int column) =>
        Error.Conflict(
            "Auditorium.DuplicateSeat",
            $"A seat already exists at row {row}, column {column}");

    public static Error DuplicateSeatCode(string seatCode) =>
        Error.Conflict(
            "Auditorium.DuplicateSeatCode",
            $"A seat with code '{seatCode}' already exists in this auditorium");

    public static Error FeaturesNotSupportedByType(AuditoriumType auditoriumType) =>
        Error.Validation(
            "Auditorium.FeaturesNotSupportedByType",
            $"The specified features are not compatible with auditorium type '{auditoriumType}'");

    public static Error AlreadyActive(Guid auditoriumId) =>
        Error.Conflict(
            "Auditorium.AlreadyActive",
            $"Auditorium '{auditoriumId}' is already active");

    public static Error AlreadyInactive(Guid auditoriumId) =>
        Error.Conflict(
            "Auditorium.AlreadyInactive",
            $"Auditorium '{auditoriumId}' is already inactive");

    public static Error CannotActivateWithoutSeats() =>
        Error.Validation(
            "Auditorium.CannotActivateWithoutSeats",
            "Cannot activate a auditorium without any enabled seats");

    public static Error InvalidFeatures() =>
        Error.Validation(
            "Auditorium.InvalidFeatures",
            "Auditorium features cannot be null");
}
