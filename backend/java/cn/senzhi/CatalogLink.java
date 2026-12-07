package cn.senzhi;

public class CatalogLink extends Item {
  public ActorSummary creator;
  public java.util.List<Item> related;
  public Item species;

  public static class ActorSummary {
    public long id;
    public String name;
  }
}
