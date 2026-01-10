using CinemaBookingSystem.Modules.Showtimes.Domain.Enums;
using CinemaBookingSystem.Shared.Domain.Common;

namespace CinemaBookingSystem.Modules.Showtimes.Domain.Errors;

public static class ShowtimeErrors
{
    public static Error NotFound(Guid showtimeId) =>
        Error.NotFound(
            "Showtime.NotFound",
            $"Showtime with ID '{showtimeId}' was not found");

    public static Error InvalidStartTime() =>
        Error.Validation(
            "Showtime.StartTime.Invalid",
            "Showtime start time must be in the future");

    public static Error InvalidDuration() =>
        Error.Validation(
            "Showtime.Duration.Invalid",
            "Showtime duration cannot be null");

    public static Error InvalidBasePrice() =>
        Error.Validation(
            "Showtime.BasePrice.Invalid",
            "Base price cannot be null");

    public static Error BasePriceMustBePositive() =>
        Error.Validation(
            "Showtime.BasePrice.NotPositive",
            "Base price must be greater than zero");

    public static Error InvalidMovieId() =>
        Error.Validation(
            "Showtime.MovieId.Invalid",
            "Movie ID cannot be empty");

    public static Error InvalidCinemaHallId() =>
        Error.Validation(
            "Showtime.CinemaHallId.Invalid",
            "Cinema hall ID cannot be empty");

    public static Error InvalidAvailableSeats() =>
        Error.Validation(
            "Showtime.AvailableSeats.Invalid",
            "Available seats cannot be negative");

    public static Error CannotStartNotScheduled() =>
        Error.Conflict(
            "Showtime.CannotStart.NotScheduled",
            "Only scheduled showtimes can be started");

    public static Error AlreadyInProgress(Guid showtimeId) =>
        Error.Conflict(
            "Showtime.AlreadyInProgress",
            $"Showtime '{showtimeId}' is already in progress");

    public static Error CannotCompleteNotInProgress() =>
        Error.Conflict(
            "Showtime.CannotComplete.NotInProgress",
            "Only in-progress showtimes can be completed");

    public static Error AlreadyCompleted(Guid showtimeId) =>
        Error.Conflict(
            "Showtime.AlreadyCompleted",
            $"Showtime '{showtimeId}' is already completed");

    public static Error CannotCancelCompleted() =>
        Error.Conflict(
            "Showtime.CannotCancel.Completed",
            "Cannot cancel a completed showtime");

    public static Error CannotCancelInProgress() =>
        Error.Conflict(
            "Showtime.CannotCancel.InProgress",
            "Cannot cancel a showtime that is in progress");

    public static Error AlreadyCancelled(Guid showtimeId) =>
        Error.Conflict(
            "Showtime.AlreadyCancelled",
            $"Showtime '{showtimeId}' is already cancelled");

    public static Error CannotCancelWithReservations(int reservationsCount) =>
        Error.Conflict(
            "Showtime.CannotCancel.HasReservations",
            $"Cannot cancel showtime with {reservationsCount} active reservations");

    public static Error CannotModifyAfterStarted() =>
        Error.Conflict(
            "Showtime.CannotModify.AfterStarted",
            "Cannot modify showtime after it has started");

    public static Error CancellationReasonRequired() =>
        Error.Validation(
            "Showtime.CancellationReason.Required",
            "Cancellation reason is required");

    public static Error InsufficientAvailableSeats(int requested, int available) =>
        Error.Conflict(
            "Showtime.InsufficientSeats",
            $"Requested {requested} seats but only {available} are available");

    public static Error SeatReservationFailed() =>
        Error.Conflict(
            "Showtime.SeatReservation.Failed",
            "Failed to reserve seats for this showtime");

    public static Error FormatNotSupportedByHall(FormatType format) =>
        Error.Validation(
            "Showtime.Format.NotSupported",
            $"Format '{format}' is not supported by the cinema hall");
}

