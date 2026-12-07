package cn.senzhi;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.time.Instant;

public class Item {
  public Long id, ownerId, unitId, parentId, areaId, taskId, speciesId, assigneeId, assetId;
  public String kind,
      title,
      body = "",
      state,
      category = "",
      ownerName,
      assigneeName,
      speciesName,
      areaName;
  @JsonIgnore public String attrs = "{}", uniqueKey;
  public boolean publicView, deleted;
  public int version = 1;
  public Instant createdAt, updatedAt;

  public Item() {}

  public Item(String kind, String title, String state, long owner) {
    this.kind = kind;
    this.title = title;
    this.state = state;
    this.ownerId = owner;
  }

  public Values getDetails() {
    return Values.parse(attrs);
  }

  public void details(Values data) {
    attrs = data.json();
  }

  public String getTitle() {
    return title;
  }

  public Long getId() {
    return id;
  }

  public String getState() {
    return state;
  }

  public String getBody() {
    return body;
  }
}
