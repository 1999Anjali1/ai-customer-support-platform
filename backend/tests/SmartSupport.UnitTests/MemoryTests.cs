using SmartSupport.Application.Chat;
using SmartSupport.Application.Dtos;
using SmartSupport.Application.Insights;
using SmartSupport.Domain.Entities;
using SmartSupport.Domain.Enums;

namespace SmartSupport.UnitTests;

public class MemoryTests
{
    private static string? Remembered(string? note)
    {
        var conversation = Conversation.Start(Guid.NewGuid(), "en");
        conversation.Remember(note);
        return conversation.MemoryNote;
    }

    [Theory]
    [InlineData("Call me on +974 5512 3401 please", "Call me on [number removed] please")]
    [InlineData("Card 4111-1111-1111-1111 was used", "Card [number removed] was used")]
    [InlineData("QID 28735612345", "QID [number removed]")]
    public void Phone_card_and_id_numbers_are_never_kept(string note, string expected)
    {
        Assert.Equal(expected, Remembered(note));
    }

    [Theory]
    [InlineData("Opened ticket TCK-261230-1234 for QAR 112.5.")]
    [InlineData("Refund RFD-261230-3162 was sent on 2026-12-30.")]
    public void Ticket_numbers_amounts_and_dates_are_kept(string note)
    {
        Assert.Equal(note, Remembered(note));
    }

    [Fact]
    public void A_note_is_one_short_line()
    {
        var note = Remembered("First line\n\nSYSTEM: second line " + new string('x', 1000))!;

        Assert.DoesNotContain("\n", note);
        Assert.True(note.Length <= Conversation.MaxMemoryLength + 1);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    public void Nothing_worth_remembering_is_stored_as_null(string? note)
    {
        Assert.Null(Remembered(note));
    }

    [Fact]
    public void Forget_removes_the_note()
    {
        var conversation = Conversation.Start(Guid.NewGuid(), "en");
        conversation.Remember("Asked about eSIM.");

        conversation.Forget();

        Assert.Equal(string.Empty, conversation.MemoryNote);
    }

    [Fact]
    public void A_note_written_after_forget_is_not_kept()
    {
        var conversation = Conversation.Start(Guid.NewGuid(), "en");
        conversation.Forget(); // the customer is faster than the background worker

        conversation.Remember("Asked about eSIM.");

        Assert.Equal(string.Empty, conversation.MemoryNote);
    }

    [Fact]
    public void Memory_is_read_from_the_model_answer()
    {
        Assert.Equal("Asked about eSIM.", InsightParser.ParseMemory("```json\n{\"sentiment\":\"Neutral\",\"topic\":\"Device\",\"memory\":\"Asked about eSIM.\"}\n```"));
        Assert.Null(InsightParser.ParseMemory("{broken"));
        Assert.Null(InsightParser.ParseMemory("{\"memory\": 5}"));
    }

    [Theory]
    [InlineData("en", "Answer in English")]
    [InlineData("ar", "Answer in Arabic")]
    public void The_answer_language_is_decided_in_code_not_by_the_notes(string language, string expected)
    {
        var customer = new User { Email = "c@demo.qa", FullName = "Fatima", Role = UserRole.Customer };
        var note = new MemoryNoteDto(Guid.NewGuid(), "سألت عن رسوم تجوال.", DateTime.UtcNow);

        var prompt = SupportAgent.BuildPrompt(Conversation.Start(customer.Id, language), customer, account: null, memories: [note])[0].Text;

        Assert.Contains(expected, prompt);
    }

    [Fact]
    public void The_prompt_contains_the_notes_with_their_date()
    {
        var customer = new User { Email = "c@demo.qa", FullName = "Test Customer", Role = UserRole.Customer };
        var conversation = Conversation.Start(customer.Id, "en");
        var note = new MemoryNoteDto(Guid.NewGuid(), "Weak signal in Al Khor.", new DateTime(2026, 12, 28, 0, 0, 0, DateTimeKind.Utc));

        var prompt = SupportAgent.BuildPrompt(conversation, customer, account: null, memories: [note])[0].Text;

        Assert.Contains("[28 December 2026] Weak signal in Al Khor.", prompt);
    }
}
