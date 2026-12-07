package cn.senzhi.field;

import java.util.ArrayList;
import java.util.List;

/** One project may have many people; one person may join many projects. */
public class ProjectRoster {
  public long id;
  public List<Member> members = new ArrayList<>();

  public static class Member {
    public long id;
    public String name;
  }
}
